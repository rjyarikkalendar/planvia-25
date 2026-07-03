// Admin-only backfill for places missing google_place_id or photos.
// Uses SerpAPI-first enrichment (with Google fallback) via _shared/placeEnrichment.ts.
// All downloaded photos are uploaded to the "images" bucket in Supabase Storage;
// only the resulting public Storage URLs are written to places.photos — never
// Google/SerpAPI URLs directly.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ADMIN_EMAILS = (Deno.env.get("ADMIN_EMAILS") ?? "")
  .split(/[,\s]+/).map(s => s.trim().toLowerCase()).filter(Boolean);

const storageBaseUrl = `${SUPABASE_URL}/storage/v1/object/public/images`;

interface Body {
  limit?: number;              // how many places to process this run
  concurrency?: number;        // parallel enrichments
  onlySince?: string;          // ISO date; default 2026-05-08
  dryRun?: boolean;
}

async function isAdmin(req: Request): Promise<boolean> {
  // Server-to-server: x-admin-token header matches ADMIN_TASK_TOKEN secret,
  // OR the Authorization bearer equals the service role key.
  const taskToken = Deno.env.get("ADMIN_TASK_TOKEN");
  const provided = req.headers.get("x-admin-token");
  if (taskToken && provided && provided === taskToken) return true;

  const auth = req.headers.get("Authorization") ?? "";
  const token = auth.replace(/^Bearer\s+/i, "");
  if (!token) return false;
  if (token === SERVICE_ROLE) return true;

  const anonClient = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_ANON_KEY")!);
  const { data, error } = await anonClient.auth.getUser(token);
  if (error || !data?.user?.email) return false;
  return ADMIN_EMAILS.includes(data.user.email.toLowerCase());
}

async function enrichOne(supabase: any, placeId: string) {
  const { resolvePlaceId, resolvePlaceDetails, resolvePhotoUrls } =
    await import("../_shared/placeEnrichment.ts");
  const { maxPhotosForTypes } = await import("../_shared/photoLimits.ts");

  const { data: place } = await supabase.from("places").select("*").eq("id", placeId).single();
  if (!place) return { placeId, status: "not_found" };
  // DB is source of truth: if we already have gpid + photos in storage, skip.
  const hasPhotos = Array.isArray(place.photos) && place.photos.length > 0;
  if (place.google_place_id && hasPhotos) return { placeId, status: "already_enriched" };

  let gid: string | null = place.google_place_id ?? null;
  let dataId: string | null = null;
  let thumbnail: string | null = null;
  let searchFull: any = null; // full SerpPlace from search — lets us skip details.
  if (!gid) {
    const query = `${place.name} ${place.address || ""}`.trim();
    const found = await resolvePlaceId(query);
    if (!found?.place_id) return { placeId, status: "no_match", query };
    gid = found.place_id;
    dataId = found.data_id ?? null;
    thumbnail = found.thumbnail ?? null;
    searchFull = found.full ?? null;
  }

  // Duplicate merge: if another place already owns this gpid, repoint & delete.
  const { data: existingWithGpid } = await supabase
    .from("places").select("id, name")
    .eq("google_place_id", gid).neq("id", placeId).maybeSingle();
  if (existingWithGpid) {
    await supabase.from("trip_plan_places")
      .update({ place_id: existingWithGpid.id }).eq("place_id", placeId);
    await supabase.from("places").delete().eq("id", placeId);
    return { placeId, status: "merged_duplicate", into: existingWithGpid.id };
  }

  // Prefer data already returned by search — this skips the details SerpAPI call
  // for the common case where search returned coords + basic fields.
  let mainDetails: any = null;
  if (searchFull && searchFull.latitude != null && searchFull.longitude != null) {
    mainDetails = {
      name: searchFull.name,
      formatted_address: searchFull.address,
      formatted_phone_number: searchFull.phone,
      website: searchFull.website,
      rating: searchFull.rating,
      types: searchFull.types,
      geometry: { location: { lat: searchFull.latitude, lng: searchFull.longitude } },
      editorial_summary: searchFull.description ? { overview: searchFull.description } : undefined,
    };
  }
  if (!mainDetails) {
    try {
      const { getCachedPlaceDetails } = await import("../_shared/placesCache.ts");
      const cached = await getCachedPlaceDetails(gid);
      if (cached?.data) mainDetails = cached.data;
    } catch { /* ignore cache errors */ }
  }
  if (!mainDetails) mainDetails = await resolvePlaceDetails(gid, "en");
  if (!mainDetails) return { placeId, status: "no_details", gid };

  const multilingual: any = place.multilingual || {};
  multilingual.en = {
    name: mainDetails.name || place.name,
    address: mainDetails.formatted_address || "",
    description: mainDetails.editorial_summary?.overview || multilingual.en?.description || "",
  };

  // Photos: download → upload to Supabase Storage → store only Storage URLs.
  const photoLimit = maxPhotosForTypes(mainDetails.types);
  const sourceUrls = await resolvePhotoUrls({
    dataId, thumbnail,
    googlePhotos: mainDetails.photos ?? null,
    limit: photoLimit,
  });
  const uploaded = await Promise.all(sourceUrls.map(async (photoUrl: string, idx: number) => {
    try {
      const r = await fetch(photoUrl);
      if (!r.ok) return null;
      const ct = r.headers.get("content-type") || "image/jpeg";
      const ext = ct.includes("png") ? "png" : "jpg";
      const buf = new Uint8Array(await (await r.blob()).arrayBuffer());
      const fileName = `places/${placeId}/${idx + 1}.${ext}`;
      const { error: upErr } = await supabase.storage.from("images")
        .upload(fileName, buf, { contentType: ct, upsert: true });
      if (upErr) { console.warn(`[backfill] upload failed ${fileName}:`, upErr.message); return null; }
      return `${storageBaseUrl}/${fileName}`;
    } catch (e) {
      console.warn(`[backfill] photo fetch failed:`, String(e));
      return null;
    }
  }));
  const validPhotos = uploaded.filter((u): u is string => !!u);

  const updateData: any = {
    google_place_id: gid,
    latitude: mainDetails.geometry?.location?.lat ?? place.latitude,
    longitude: mainDetails.geometry?.location?.lng ?? place.longitude,
    phone: mainDetails.formatted_phone_number ?? place.phone,
    website: mainDetails.website ?? place.website,
    rating: mainDetails.rating ?? place.rating,
    types: mainDetails.types ?? place.types,
    multilingual,
    address: mainDetails.formatted_address ?? place.address,
    name: mainDetails.name ?? place.name,
    needs_geocoding: false,
  };
  if (validPhotos.length > 0) updateData.photos = validPhotos;

  await supabase.from("places").update(updateData).eq("id", placeId);
  return { placeId, status: "enriched", photos: validPhotos.length, gid };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  if (!(await isAdmin(req))) {
    return new Response(JSON.stringify({ error: "forbidden" }), {
      status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  let body: Body = {};
  try { body = await req.json(); } catch { /* allow empty */ }
  const limit = Math.min(Math.max(body.limit ?? 25, 1), 500);
  const concurrency = Math.min(Math.max(body.concurrency ?? 4, 1), 8);
  const onlySince = body.onlySince ?? "2026-05-08";
  const dryRun = !!body.dryRun;

  const supabase = createClient(SUPABASE_URL, SERVICE_ROLE);

  const { data: rows, error } = await supabase
    .from("places")
    .select("id, name, created_at, google_place_id, photos")
    .gte("created_at", onlySince)
    .or("google_place_id.is.null,photos.is.null")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const candidates = (rows || []).filter(r =>
    !r.google_place_id || !Array.isArray(r.photos) || r.photos.length === 0
  );

  if (dryRun) {
    return new Response(JSON.stringify({ dryRun: true, candidates: candidates.length, ids: candidates.map(c => c.id) }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // Reset SerpAPI counters so the response reflects only THIS invocation.
  const { resetSerpApiCounters, getSerpApiCounters } = await import("../_shared/serpApi.ts");
  resetSerpApiCounters();

  const results: any[] = [];
  for (let i = 0; i < candidates.length; i += concurrency) {
    const slice = candidates.slice(i, i + concurrency);
    const out = await Promise.all(slice.map(p => enrichOne(supabase, p.id).catch(e => ({
      placeId: p.id, status: "error", error: String(e),
    }))));
    results.push(...out);
  }

  const summary = results.reduce<Record<string, number>>((acc, r: any) => {
    acc[r.status] = (acc[r.status] ?? 0) + 1;
    return acc;
  }, {});

  const serpapi_calls = getSerpApiCounters();

  return new Response(JSON.stringify({ processed: results.length, summary, serpapi_calls, results }), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
