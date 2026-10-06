import "../_shared/placesNewShim.ts";
import { serve } from "https://deno.land/std@0.192.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.48.1";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
    const { action, planId, photos, access, expires_at, limit } = await req.json();

    // Actions that don't require planId
    if (action === "fix_all_images") {
      return await fixAllExternalImages(supabase, limit || 20);
    }

    if (action === "fix_all_covers") {
      return await fixAllMissingCovers(supabase, limit || 20);
    }

    if (!planId) {
      return new Response(JSON.stringify({ error: "planId required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "auto_cover") {
      const result = await autoSetCoverFromAttractions(supabase, planId);
      return new Response(JSON.stringify(result), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "set_cover") {
      const { error } = await supabase
        .from("trip_plans")
        .update({ photos })
        .eq("id", planId);
      if (error) throw error;
      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "toggle_access") {
      const { error } = await supabase
        .from("trip_plans")
        .update({ access, expires_at: expires_at || null })
        .eq("id", planId);
      if (error) throw error;
      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "delete") {
      // Delete trip_plan_places first
      const { error: placesErr } = await supabase
        .from("trip_plan_places")
        .delete()
        .eq("trip_plan_id", planId);
      if (placesErr) console.error("Error deleting places:", placesErr);

      const { error: planErr } = await supabase
        .from("trip_plans")
        .delete()
        .eq("id", planId);
      if (planErr) throw planErr;

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "Unknown action" }), {
      status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("[admin-plans] Error:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

async function fixAllExternalImages(supabase: any, limit: number) {
  const GOOGLE_PLACES_API_KEY = (Deno.env.get("GOOGLE_API_KEY") ?? Deno.env.get("GOOGLE_PLACES_API_KEY"));
  if (!GOOGLE_PLACES_API_KEY) {
    return new Response(JSON.stringify({ error: "GOOGLE_PLACES_API_KEY not configured" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const storageBaseUrl = `${SUPABASE_URL}/storage/v1/object/public/images`;

  // Get places with photos that are NOT in our storage
  const { data: places, error } = await supabase
    .from("places")
    .select("id, name, photos, google_place_id")
    .not("photos", "is", null)
    .limit(500);

  if (error) throw error;

  // Filter to only places with external photos
  const placesWithExternalPhotos = (places || []).filter((p: any) =>
    p.photos?.some((url: string) => !url.includes("supabase.co/storage"))
  );

  console.log(`[fix-images] Found ${placesWithExternalPhotos.length} places with external photos, processing ${limit}`);

  const toProcess = placesWithExternalPhotos.slice(0, limit);
  const results: any[] = [];

  for (const place of toProcess) {
    try {
      if (!place.google_place_id) {
        results.push({ id: place.id, name: place.name, status: "no_google_id" });
        continue;
      }

      // Get fresh photos from Google Places API
      const detailsUrl = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${place.google_place_id}&fields=photos&key=${GOOGLE_PLACES_API_KEY}`;
      const detailsRes = await fetch(detailsUrl);
      const detailsData = await detailsRes.json();

      if (detailsData.status !== "OK" || !detailsData.result?.photos?.length) {
        results.push({ id: place.id, name: place.name, status: "no_google_photos" });
        continue;
      }

      const { maxPhotosForTypes } = await import("../_shared/photoLimits.ts");
      const googlePhotos = detailsData.result.photos.slice(0, maxPhotosForTypes(place.types));
      const photoUrls: string[] = [];

      for (let i = 0; i < googlePhotos.length; i++) {
        const photoRef = googlePhotos[i].photo_reference;
        if (!photoRef) continue;

        const photoUrl = `https://maps.googleapis.com/maps/api/place/photo?maxwidth=800&photo_reference=${photoRef}&key=${GOOGLE_PLACES_API_KEY}`;
        const photoRes = await fetch(photoUrl);
        if (!photoRes.ok) continue;

        const contentType = photoRes.headers.get("content-type") || "image/jpeg";
        const ext = contentType.includes("png") ? "png" : contentType.includes("webp") ? "webp" : "jpg";
        const blob = await photoRes.blob();
        const buffer = new Uint8Array(await blob.arrayBuffer());

        const fileName = `places/${place.id}/${i + 1}.${ext}`;
        const { error: uploadError } = await supabase.storage
          .from("images")
          .upload(fileName, buffer, { contentType, upsert: true });

        if (uploadError) {
          console.warn(`[fix-images] Upload failed for ${fileName}:`, uploadError.message);
          continue;
        }

        photoUrls.push(`${storageBaseUrl}/${fileName}`);
      }

      if (photoUrls.length > 0) {
        await supabase.from("places").update({ photos: photoUrls }).eq("id", place.id);
        results.push({ id: place.id, name: place.name, status: "fixed", photos: photoUrls.length });
        console.log(`[fix-images] ✅ Fixed "${place.name}" with ${photoUrls.length} photos`);
      } else {
        results.push({ id: place.id, name: place.name, status: "no_photos_downloaded" });
      }
    } catch (err) {
      console.error(`[fix-images] Error for ${place.id}:`, err);
      results.push({ id: place.id, name: place.name, status: "error", error: String(err) });
    }
  }

  const fixed = results.filter(r => r.status === "fixed").length;
  console.log(`[fix-images] Done. ${fixed}/${toProcess.length} fixed. Total remaining: ${placesWithExternalPhotos.length - fixed}`);

  return new Response(JSON.stringify({
    success: true,
    totalWithExternalPhotos: placesWithExternalPhotos.length,
    processed: toProcess.length,
    fixed,
    results,
  }), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

const COVER_EXCLUDE_TYPES = new Set([
  "restaurant", "cafe", "bar", "pub", "night_club",
  "food", "meal_takeaway", "meal_delivery", "bakery",
]);

async function autoSetCoverFromAttractions(supabase: any, planId: string) {
  const storageBaseUrl = `${SUPABASE_URL}/storage/v1/object/public/images`;

  const { data: planRow } = await supabase
    .from("trip_plans")
    .select("id, name, photos")
    .eq("id", planId)
    .single();
  if (!planRow) return { success: false, error: "plan not found" };
  if (planRow.photos && planRow.photos.length > 0) {
    return { success: true, status: "already_has_cover", planId };
  }

  const { data: firstFive } = await supabase
    .from("trip_plan_places")
    .select("day_number, order_number, places(id, name, types, photos)")
    .eq("trip_plan_id", planId)
    .order("day_number")
    .order("order_number")
    .limit(5);

  if (!firstFive || firstFive.length === 0) {
    return { success: false, status: "no_places", planId };
  }

  const candidate = (firstFive as any[]).find((row) => {
    const p = row.places;
    if (!p) return false;
    const types: string[] = p.types || [];
    if (types.some((t) => COVER_EXCLUDE_TYPES.has(t))) return false;
    return Array.isArray(p.photos) && p.photos.length > 0;
  });

  if (!candidate?.places) {
    return { success: false, status: "no_eligible_attraction", planId };
  }

  const place = candidate.places as any;
  const sourcePhotos: string[] = (place.photos || []).slice(0, 3);
  const finalUrls: string[] = [];

  for (let i = 0; i < sourcePhotos.length; i++) {
    const src = sourcePhotos[i];
    try {
      if (src.includes("/storage/v1/object/public/images/")) {
        finalUrls.push(src);
        continue;
      }
      const res = await fetch(src);
      if (!res.ok) continue;
      const ct = res.headers.get("content-type") || "image/jpeg";
      const ext = ct.includes("png") ? "png" : ct.includes("webp") ? "webp" : "jpg";
      const buffer = new Uint8Array(await (await res.blob()).arrayBuffer());
      const fileName = `trip_plans/${planId}/${i + 1}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from("images")
        .upload(fileName, buffer, { contentType: ct, upsert: true });
      if (upErr) continue;
      finalUrls.push(`${storageBaseUrl}/${fileName}`);
    } catch { /* skip */ }
  }

  if (finalUrls.length === 0) {
    return { success: false, status: "upload_failed", planId };
  }

  await supabase.from("trip_plans").update({ photos: finalUrls }).eq("id", planId);
  return { success: true, status: "cover_set", planId, sourcePlace: place.name, count: finalUrls.length };
}

async function fixAllMissingCovers(supabase: any, limit: number) {
  // Find plans without cover photos
  const { data: plans, error } = await supabase
    .from("trip_plans")
    .select("id, name, photos")
    .or("photos.is.null,photos.eq.{}")
    .limit(limit);
  if (error) return new Response(JSON.stringify({ error: error.message }), {
    status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

  const results: any[] = [];
  for (const plan of plans || []) {
    if (plan.photos && plan.photos.length > 0) continue;
    const r = await autoSetCoverFromAttractions(supabase, plan.id);
    results.push({ id: plan.id, name: plan.name, ...r });
  }

  const fixed = results.filter((r) => r.status === "cover_set").length;
  return new Response(JSON.stringify({
    success: true, total: results.length, fixed, results,
  }), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

