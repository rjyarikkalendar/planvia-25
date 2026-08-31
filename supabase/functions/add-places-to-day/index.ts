import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.48.1";
import {
  verifyPlaceInLocation,
  locationPromptClause,
  type LocationContext,
  type LocationType,
} from "../_shared/locationValidator.ts";

const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");
const GOOGLE_PLACES_API_KEY = (Deno.env.get("GOOGLE_API_KEY") ?? Deno.env.get("GOOGLE_PLACES_API_KEY"));
const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Category → Google place types mapping
const CATEGORY_TYPES: Record<string, string[]> = {
  gastronomic: ["restaurant", "cafe", "bakery", "food", "meal_takeaway", "meal_delivery"],
  cultural: ["museum", "art_gallery", "tourist_attraction", "church", "hindu_temple", "mosque", "synagogue", "landmark", "place_of_worship"],
  nature: ["park", "natural_feature", "zoo", "campground", "rv_park", "aquarium"],
  nightlife: ["bar", "night_club"],
};

const ALL_CATEGORY_TYPES = Object.values(CATEGORY_TYPES).flat();

type Category = keyof typeof CATEGORY_TYPES;

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const {
      tripPlanId,
      dayNumber,
      categories = [] as Category[], // empty = any
      count = 1,
      language = "en",
    } = body;

    if (!tripPlanId || !dayNumber) {
      return new Response(JSON.stringify({ success: false, error: "tripPlanId and dayNumber are required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const safeCount = Math.max(1, Math.min(5, Number(count) || 1));
    const safeCats = Array.isArray(categories) ? categories.filter((c: string) => c in CATEGORY_TYPES) : [];
    if (safeCats.length > safeCount) {
      return new Response(JSON.stringify({ success: false, error: "count must be >= number of categories" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!);
    const storageBaseUrl = `${SUPABASE_URL}/storage/v1/object/public/images`;

    // Load trip plan (with location context)
    const { data: plan, error: planErr } = await supabase
      .from("trip_plans")
      .select("id, name, location, location_type, location_region, location_radius_km")
      .eq("id", tripPlanId).maybeSingle();
    if (planErr || !plan) {
      return new Response(JSON.stringify({ success: false, error: "Trip plan not found" }), {
        status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const cityName = extractCity(plan.location, plan.name);
    const locCtx: LocationContext = buildLocationContext(plan);
    console.log(`[add-places-to-day] plan=${tripPlanId} day=${dayNumber} city="${cityName}" locType=${locCtx.type} cats=${safeCats.join(",") || "ANY"} count=${safeCount}`);

    // Existing places in this plan
    const { data: existingLinks } = await supabase
      .from("trip_plan_places")
      .select("place_id, day_number, order_number, places(id, name, google_place_id, types)")
      .eq("trip_plan_id", tripPlanId);

    const existingPlaceIds = new Set<string>();
    const existingGoogleIds = new Set<string>();
    const existingNames: string[] = [];
    let maxOrderInDay = 0;
    for (const link of existingLinks || []) {
      if (link.place_id) existingPlaceIds.add(link.place_id);
      const p: any = (link as any).places;
      if (p?.google_place_id) existingGoogleIds.add(p.google_place_id);
      if (p?.name) existingNames.push(p.name);
      if (link.day_number === dayNumber && (link.order_number || 0) > maxOrderInDay) {
        maxOrderInDay = link.order_number;
      }
    }

    // --- Step 1: pull from DB ---
    const targetTypes = safeCats.length > 0
      ? safeCats.flatMap((c: Category) => CATEGORY_TYPES[c])
      : ALL_CATEGORY_TYPES;

    const dbCandidates = await findDbCandidates(supabase, {
      cityName,
      types: targetTypes,
      excludePlaceIds: existingPlaceIds,
    });
    console.log(`[add-places-to-day] DB candidates: ${dbCandidates.length}`);

    // Pick balanced selection (per-category if categories chosen)
    const selectedFromDb = pickBalanced(dbCandidates, safeCats, safeCount);
    console.log(`[add-places-to-day] Selected from DB: ${selectedFromDb.length}`);

    selectedFromDb.forEach((p) => {
      existingPlaceIds.add(p.id);
      if (p.google_place_id) existingGoogleIds.add(p.google_place_id);
      if (p.name) existingNames.push(p.name);
    });

    // --- Step 2: fill gap via AI ---
    const remaining = safeCount - selectedFromDb.length;
    const aiCreatedPlaceIds: string[] = [];

    if (remaining > 0) {
      // Determine missing categories per balance
      const missingCats = computeMissingCategories(safeCats, selectedFromDb, safeCount);
      console.log(`[add-places-to-day] AI need ${remaining}, missing cats=${missingCats.join(",") || "ANY"}`);

      const aiPlaces = await generateViaAI({
        destination: cityName || plan.name,
        language,
        existingNames,
        categories: missingCats,
        count: remaining,
        bufferCount: 5, // request +5 backup places to compensate invalid/duplicate
        locationClause: locationPromptClause(locCtx),
      });

      for (const ap of aiPlaces) {
        if (aiCreatedPlaceIds.length >= remaining) break;

        const resolvedGid = await findGooglePlaceId(ap.name, cityName || plan.name);
        if (resolvedGid && existingGoogleIds.has(resolvedGid)) {
          console.log(`[add-places-to-day] AI duplicate skipped: "${ap.name}"`);
          continue;
        }

        // Strict location verification (skip if outside expected location)
        if (resolvedGid && locCtx.type !== "unknown") {
          const verdict = await verifyPlaceInLocation(resolvedGid, locCtx);
          if (!verdict.ok) {
            console.log(`[add-places-to-day] location reject "${ap.name}": ${verdict.reason}`);
            continue;
          }
        }

        // Find or create place
        let placeId: string | null = null;
        if (resolvedGid) {
          const { data: byGid } = await supabase.from("places")
            .select("id").eq("google_place_id", resolvedGid).maybeSingle();
          if (byGid) placeId = byGid.id;
        }
        if (!placeId) {
          const { data: byName } = await supabase.from("places")
            .select("id").eq("name", ap.name).maybeSingle();
          if (byName) placeId = byName.id;
        }
        if (!placeId) {
          let lat: number | null = null, lng: number | null = null;
          if (GOOGLE_PLACES_API_KEY) {
            const c = await geocodePlace(ap.name, cityName || plan.name);
            if (c) { lat = c.lat; lng = c.lng; }
          }
          const { data: created, error } = await supabase.from("places").insert({
            google_place_id: resolvedGid,
            name: ap.name,
            types: ap.types || [],
            description: ap.description || "",
            latitude: lat,
            longitude: lng,
            needs_geocoding: !lat,
          }).select("id").single();
          if (error || !created) {
            console.warn(`[add-places-to-day] Failed to create "${ap.name}": ${error?.message}`);
            continue;
          }
          placeId = created.id;
          aiCreatedPlaceIds.push(placeId);
        }

        if (existingPlaceIds.has(placeId)) continue;
        existingPlaceIds.add(placeId);
        if (resolvedGid) existingGoogleIds.add(resolvedGid);
        existingNames.push(ap.name);

        selectedFromDb.push({
          id: placeId,
          name: ap.name,
          google_place_id: resolvedGid,
          types: ap.types || [],
        } as any);
      }
    }

    if (selectedFromDb.length === 0) {
      return new Response(JSON.stringify({ success: false, error: "No places could be added" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // --- Step 3: insert links to the target day ---
    const inserts = selectedFromDb.map((p, idx) => ({
      trip_plan_id: tripPlanId,
      place_id: p.id,
      day_number: dayNumber,
      order_number: maxOrderInDay + idx + 1,
    }));

    const { error: insertErr } = await supabase.from("trip_plan_places").insert(inserts);
    if (insertErr) {
      console.error("[add-places-to-day] insert error:", insertErr);
      return new Response(JSON.stringify({ success: false, error: insertErr.message }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // --- Step 3b: re-order the whole day by nearest-neighbour walking route ---
    try {
      await reorderDayByProximity(supabase, tripPlanId, dayNumber);
    } catch (e) {
      console.warn("[add-places-to-day] reorder failed:", String(e));
    }


    // --- Step 4: enrich AI-created places + translate (non-blocking) ---
    if (aiCreatedPlaceIds.length > 0) {
      try {
        await enrichPlacesInline(supabase, aiCreatedPlaceIds, storageBaseUrl);
      } catch (e) {
        console.warn("[add-places-to-day] enrichment failed:", String(e));
      }
      try {
        const translateUrl = `${SUPABASE_URL}/functions/v1/translate-plan`;
        await fetch(translateUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json", "Authorization": `Bearer ${SUPABASE_SERVICE_ROLE_KEY}` },
          body: JSON.stringify({ planId: tripPlanId }),
        });
      } catch (e) { console.warn("[add-places-to-day] translate failed:", String(e)); }
    }

    return new Response(JSON.stringify({
      success: true,
      addedCount: selectedFromDb.length,
      fromDb: selectedFromDb.length - aiCreatedPlaceIds.length,
      fromAI: aiCreatedPlaceIds.length,
    }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });

  } catch (error) {
    console.error("[add-places-to-day] Error:", error);
    return new Response(JSON.stringify({ success: false, error: String(error) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

// ── Helpers ─────────────────────────────────────────────────

function extractCity(location: any, fallbackName: string): string {
  if (location && typeof location === "object") {
    return (location.city || location.name || location.destination || "").toString().trim() || fallbackName || "";
  }
  return fallbackName || "";
}

function buildLocationContext(plan: any): LocationContext {
  const loc = plan?.location && typeof plan.location === "object" ? plan.location : {};
  const rawType = (plan?.location_type as string | null) || null;
  const type: LocationType =
    rawType === "city" || rawType === "country" || rawType === "region" ||
    rawType === "continent" || rawType === "unknown"
      ? rawType
      : (loc.city ? "city" : loc.country ? "country" : loc.continent ? "continent" : "unknown");
  return {
    type,
    city: loc.city || undefined,
    region: plan?.location_region || loc.region || undefined,
    country: loc.country || undefined,
    continent: loc.continent || undefined,
  };
}

function categoryOfPlace(types: string[] = []): Category | null {
  const lc = (types || []).map((t) => t.toLowerCase());
  for (const cat of Object.keys(CATEGORY_TYPES) as Category[]) {
    if (CATEGORY_TYPES[cat].some((t) => lc.includes(t))) return cat;
  }
  return null;
}

async function findDbCandidates(
  supabase: any,
  opts: { cityName: string; types: string[]; excludePlaceIds: Set<string> }
) {
  // Filter by city in address (case-insensitive) + at least one matching type
  let q = supabase
    .from("places")
    .select("id, name, google_place_id, types, address, rating, photos")
    .overlaps("types", opts.types)
    .order("rating", { ascending: false, nullsFirst: false })
    .limit(200);

  if (opts.cityName) {
    q = q.ilike("address", `%${opts.cityName}%`);
  }
  const { data, error } = await q;
  if (error) {
    console.warn("[add-places-to-day] DB query error:", error.message);
    return [];
  }
  return (data || []).filter((p: any) => !opts.excludePlaceIds.has(p.id));
}

function pickBalanced(
  candidates: any[],
  categories: Category[],
  count: number
): any[] {
  if (candidates.length === 0) return [];
  if (categories.length === 0) {
    return candidates.slice(0, count);
  }

  // Group by category (first-match wins)
  const byCat: Record<string, any[]> = {};
  for (const cat of categories) byCat[cat] = [];
  for (const p of candidates) {
    const c = categoryOfPlace(p.types || []);
    if (c && categories.includes(c) && byCat[c].length < 50) byCat[c].push(p);
  }

  const selected: any[] = [];
  const used = new Set<string>();

  // Round 1: at least one per requested category
  for (const cat of categories) {
    const pick = byCat[cat]?.find((p) => !used.has(p.id));
    if (pick) { selected.push(pick); used.add(pick.id); }
  }

  // Round 2: fill remaining slots round-robin across categories by rating
  let i = 0;
  while (selected.length < count) {
    let added = false;
    for (const cat of categories) {
      if (selected.length >= count) break;
      const pick = byCat[cat]?.find((p) => !used.has(p.id));
      if (pick) { selected.push(pick); used.add(pick.id); added = true; }
    }
    if (!added) break;
    if (i++ > 20) break;
  }
  return selected;
}

function computeMissingCategories(
  requested: Category[],
  alreadyPicked: any[],
  count: number
): Category[] {
  if (requested.length === 0) return [];
  const covered = new Set<string>();
  for (const p of alreadyPicked) {
    const c = categoryOfPlace(p.types || []);
    if (c) covered.add(c);
  }
  const missing = requested.filter((c) => !covered.has(c));
  // If all categories covered but slots remain, repeat requested categories
  if (missing.length === 0) return requested;
  return missing;
}

async function findGooglePlaceId(placeName: string, destination: string): Promise<string | null> {
  if (!placeName) return null;
  try {
    const { resolvePlaceId } = await import("../_shared/placeEnrichment.ts");
    const query = destination ? `${placeName}, ${destination}` : placeName;
    const r = await resolvePlaceId(query);
    return r?.place_id || null;
  } catch { return null; }
}

async function geocodePlace(placeName: string, destination: string) {
  try {
    const { resolveGeocode } = await import("../_shared/placeEnrichment.ts");
    return await resolveGeocode(`${placeName}, ${destination}`);
  } catch { return null; }
}

// ── AI generation ───────────────────────────────────────────

async function generateViaAI(opts: {
  destination: string;
  language: string;
  existingNames: string[];
  categories: Category[];
  count: number;
  bufferCount?: number;
  locationClause?: string;
}) {
  if (!OPENAI_API_KEY) {
    console.warn("[add-places-to-day] OPENAI_API_KEY missing — cannot top up via AI");
    return [];
  }

  const langName = ({ ru: "Russian", en: "English", es: "Spanish" } as any)[opts.language] || "English";
  const catDescription = opts.categories.length > 0
    ? opts.categories.map((c) => {
        if (c === "gastronomic") return "gastronomic (restaurant/cafe/bakery)";
        if (c === "cultural") return "cultural (museum/landmark/gallery/church)";
        if (c === "nature") return "nature (park/garden/natural site/zoo)";
        if (c === "nightlife") return "nightlife (bar/pub/night club)";
        return c;
      }).join(", ")
    : "any interesting (mix of cultural, nature, gastronomic)";

  const exclusion = opts.existingNames.length > 0
    ? `\nForbidden (already in plan, do NOT repeat):\n${opts.existingNames.map(n => `- "${n}"`).join("\n")}\n`
    : "";

  // Ask for count + buffer to leave room for dedup AND location-validation rejects
  const buffer = Math.max(0, opts.bufferCount ?? 5);
  const askCount = Math.max(opts.count + buffer, opts.count * 2);
  const locationLine = opts.locationClause ? `\n${opts.locationClause}\n` : "";

  const prompt = `Suggest exactly ${askCount} REAL places in/near "${opts.destination}" for a tourist.
Categories required: ${catDescription}.
Distribute across the requested categories evenly.${exclusion}${locationLine}
Each place must be findable on Google Maps with that exact name.
All text in ${langName}.

Respond ONLY in JSON:
{"places":[{"name":"...","types":["restaurant"],"description":"1 short sentence","category":"gastronomic|cultural|nature|nightlife"}]}`;

  try {
    const r = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${OPENAI_API_KEY}` },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: "You are a travel expert. Respond ONLY with valid JSON, no markdown." },
          { role: "user", content: prompt },
        ],
        temperature: 0.4,
        max_tokens: 2500,
        response_format: { type: "json_object" },
      }),
    });
    if (!r.ok) {
      console.warn("[add-places-to-day] AI status", r.status, await r.text());
      return [];
    }
    const data = await r.json();
    const content = data.choices?.[0]?.message?.content;
    if (!content) return [];
    const parsed = typeof content === "string" ? JSON.parse(content) : content;
    const list = Array.isArray(parsed?.places) ? parsed.places : [];
    return list.filter((p: any) => p?.name).map((p: any) => ({
      name: p.name,
      types: Array.isArray(p.types) ? p.types : [],
      description: p.description || "",
    }));
  } catch (e) {
    console.warn("[add-places-to-day] AI error:", String(e));
    return [];
  }
}

// ── Enrichment (lean copy from add-attractions) ─────────────

async function enrichPlacesInline(supabase: any, placeIds: string[], storageBaseUrl: string) {
  const CONCURRENCY = 3;
  for (let i = 0; i < placeIds.length; i += CONCURRENCY) {
    const batch = placeIds.slice(i, i + CONCURRENCY);
    await Promise.all(batch.map((pid) => enrichSinglePlace(supabase, pid, storageBaseUrl)));
  }
}

async function enrichSinglePlace(supabase: any, placeId: string, storageBaseUrl: string) {
  try {
    const { data: place } = await supabase.from("places").select("*").eq("id", placeId).single();
    if (!place) return;
    if (place.google_place_id && place.photos?.length > 0) return;

    const { resolvePlaceId, resolvePlaceDetails, resolvePhotoUrls } = await import("../_shared/placeEnrichment.ts");

    let gid: string | null = place.google_place_id ?? null;
    let dataId: string | null = null;
    let thumbnail: string | null = null;
    if (!gid) {
      const found = await resolvePlaceId(`${place.name} ${place.address || ""}`.trim());
      if (!found?.place_id) return;
      gid = found.place_id;
      dataId = found.data_id ?? null;
      thumbnail = found.thumbnail ?? null;
    }

    // English-only details. RU/ES filled later by translate-plan via Lovable AI.
    let mainDetails: any = null;
    try {
      const { getCachedPlaceDetails } = await import("../_shared/placesCache.ts");
      const cached = await getCachedPlaceDetails(gid);
      if (cached?.data) {
        mainDetails = cached.data;
        console.log(`[add-places-to-day] ✅ cache HIT for ${gid}`);
      }
    } catch (err) {
      console.warn(`[add-places-to-day] cache lookup failed:`, String(err));
    }
    if (!mainDetails) {
      mainDetails = await resolvePlaceDetails(gid, "en");
    }

    const multilingual: any = place.multilingual || {};
    if (mainDetails) {
      multilingual.en = {
        name: mainDetails.name || place.name,
        address: mainDetails.formatted_address || "",
        description: mainDetails.editorial_summary?.overview || multilingual.en?.description || "",
      };
    }
    if (!mainDetails) return;

    const { maxPhotosForTypes } = await import("../_shared/photoLimits.ts");
    const photoLimit = maxPhotosForTypes(mainDetails.types);
    const sourceUrls = await resolvePhotoUrls({
      dataId,
      thumbnail,
      googlePhotos: mainDetails.photos ?? null,
      limit: photoLimit,
    });
    const photoUrls = await Promise.all(sourceUrls.map(async (photoUrl: string, idx: number) => {
      try {
        const pr = await fetch(photoUrl);
        if (!pr.ok) return null;
        const ct = pr.headers.get("content-type") || "image/jpeg";
        const ext = ct.includes("png") ? "png" : "jpg";
        const buf = new Uint8Array(await (await pr.blob()).arrayBuffer());
        const fileName = `places/${placeId}/${idx + 1}.${ext}`;
        await supabase.storage.from("images").upload(fileName, buf, { contentType: ct, upsert: true });
        return `${storageBaseUrl}/${fileName}`;
      } catch { return null; }
    }));
    const validPhotos = photoUrls.filter(Boolean);

    const updateData: any = {
      google_place_id: gid,
      latitude: mainDetails.geometry?.location?.lat || place.latitude,
      longitude: mainDetails.geometry?.location?.lng || place.longitude,
      phone: mainDetails.formatted_phone_number || place.phone,
      website: mainDetails.website || place.website,
      rating: mainDetails.rating || place.rating,
      types: mainDetails.types || place.types,
      multilingual,
      address: mainDetails.formatted_address || place.address,
      name: mainDetails.name || place.name,
      needs_geocoding: false,
    };
    if (validPhotos.length > 0) updateData.photos = validPhotos;
    await supabase.from("places").update(updateData).eq("id", placeId);
  } catch (err) {
    console.warn(`[add-places-to-day][enrich] err ${placeId}:`, String(err));
  }
}

// ── Proximity ordering ───────────────────────────────────────
function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

/** Sort all places of one day into a nearest-neighbour walking order. */
async function reorderDayByProximity(supabase: any, tripPlanId: string, dayNumber: number) {
  const { data: links } = await supabase
    .from("trip_plan_places")
    .select("id, order_number, places(id, latitude, longitude)")
    .eq("trip_plan_id", tripPlanId)
    .eq("day_number", dayNumber)
    .order("order_number", { ascending: true });

  if (!links || links.length < 3) return;

  const withCoords = links.filter((l: any) => l.places?.latitude != null && l.places?.longitude != null);
  const withoutCoords = links.filter((l: any) => !(l.places?.latitude != null && l.places?.longitude != null));
  if (withCoords.length < 3) return;

  const ordered: any[] = [withCoords[0]];
  const remaining = withCoords.slice(1);
  while (remaining.length > 0) {
    const last = ordered[ordered.length - 1].places;
    let nearest = 0;
    let nearestDist = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const p = remaining[i].places;
      const d = haversineKm(Number(last.latitude), Number(last.longitude), Number(p.latitude), Number(p.longitude));
      if (d < nearestDist) { nearestDist = d; nearest = i; }
    }
    ordered.push(remaining.splice(nearest, 1)[0]);
  }

  const final = [...ordered, ...withoutCoords];
  await Promise.all(
    final.map((l, idx) =>
      supabase.from("trip_plan_places").update({ order_number: idx + 1 }).eq("id", l.id)
    )
  );
  console.log(`[add-places-to-day] day ${dayNumber} reordered by proximity (${final.length} places)`);
}
