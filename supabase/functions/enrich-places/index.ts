import { serve } from "https://deno.land/std@0.192.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.48.1";

const GOOGLE_PLACES_API_KEY = Deno.env.get("GOOGLE_PLACES_API_KEY");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    if (!GOOGLE_PLACES_API_KEY) throw new Error("GOOGLE_PLACES_API_KEY not configured");
    if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) throw new Error("Supabase config missing");

    const { placeIds } = await req.json();
    if (!placeIds || !Array.isArray(placeIds) || placeIds.length === 0) {
      throw new Error("placeIds array is required");
    }

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
    const storageBaseUrl = `${SUPABASE_URL}/storage/v1/object/public/images`;

    console.log(`[enrich-places] Enriching ${placeIds.length} places`);

    const results: any[] = [];

    for (const placeId of placeIds) {
      try {
        // Get current place data
        const { data: place, error: placeError } = await supabase
          .from("places")
          .select("*")
          .eq("id", placeId)
          .single();

        if (placeError || !place) {
          console.warn(`[enrich-places] Place ${placeId} not found`);
          continue;
        }

        // Skip if already enriched (has google_place_id)
        if (place.google_place_id) {
          console.log(`[enrich-places] Place "${place.name}" already enriched, skipping`);
          results.push({ placeId, name: place.name, status: "skipped" });
          continue;
        }

        // Search Google Places by name + address
        const searchQuery = `${place.name} ${place.address || ""}`.trim();
        console.log(`[enrich-places] Searching Google Places for: "${searchQuery}"`);

        const findPlaceUrl = `https://maps.googleapis.com/maps/api/place/findplacefromtext/json?input=${encodeURIComponent(searchQuery)}&inputtype=textquery&fields=place_id&key=${GOOGLE_PLACES_API_KEY}`;
        const searchRes = await fetch(findPlaceUrl);
        const searchData = await searchRes.json();

        if (!searchData.candidates?.[0]?.place_id) {
          console.warn(`[enrich-places] No Google result for "${searchQuery}"`);
          results.push({ placeId, name: place.name, status: "not_found" });
          continue;
        }

        const googlePlaceId = searchData.candidates[0].place_id;
        console.log(`[enrich-places] Found google_place_id: ${googlePlaceId} for "${place.name}"`);

        // Get full place details
        const detailsFields = "name,formatted_address,formatted_phone_number,website,rating,geometry,photos,types,editorial_summary";
        const detailsUrl = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${googlePlaceId}&fields=${detailsFields}&language=en&key=${GOOGLE_PLACES_API_KEY}`;
        const detailsRes = await fetch(detailsUrl);
        const detailsData = await detailsRes.json();

        if (detailsData.status !== "OK" || !detailsData.result) {
          console.warn(`[enrich-places] Details failed for ${googlePlaceId}: ${detailsData.status}`);
          results.push({ placeId, name: place.name, status: "details_failed" });
          continue;
        }

        const gPlace = detailsData.result;

        // Fetch multilingual details (ru, es)
        const multilingual: any = place.multilingual || {};

        // English data from main request
        multilingual.en = {
          name: gPlace.name || place.name,
          address: gPlace.formatted_address || place.address || "",
          description: gPlace.editorial_summary?.overview || multilingual.en?.description || "",
        };

        // Fetch Russian details
        const ruDetailsUrl = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${googlePlaceId}&fields=name,formatted_address,editorial_summary&language=ru&key=${GOOGLE_PLACES_API_KEY}`;
        const ruRes = await fetch(ruDetailsUrl);
        const ruData = await ruRes.json();
        if (ruData.status === "OK" && ruData.result) {
          multilingual.ru = {
            name: ruData.result.name || multilingual.ru?.name || gPlace.name,
            address: ruData.result.formatted_address || multilingual.ru?.address || "",
            description: ruData.result.editorial_summary?.overview || multilingual.ru?.description || "",
          };
        }

        // Fetch Spanish details
        const esDetailsUrl = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${googlePlaceId}&fields=name,formatted_address,editorial_summary&language=es&key=${GOOGLE_PLACES_API_KEY}`;
        const esRes = await fetch(esDetailsUrl);
        const esData = await esRes.json();
        if (esData.status === "OK" && esData.result) {
          multilingual.es = {
            name: esData.result.name || multilingual.es?.name || gPlace.name,
            address: esData.result.formatted_address || multilingual.es?.address || "",
            description: esData.result.editorial_summary?.overview || multilingual.es?.description || "",
          };
        }

        // Download and save photos to storage
        const photoUrls: string[] = [];
        const googlePhotos = gPlace.photos?.slice(0, 3) || [];

        for (let i = 0; i < googlePhotos.length; i++) {
          try {
            const photoRef = googlePhotos[i].photo_reference;
            const photoUrl = `https://maps.googleapis.com/maps/api/place/photo?maxwidth=800&photo_reference=${photoRef}&key=${GOOGLE_PLACES_API_KEY}`;

            const photoRes = await fetch(photoUrl);
            if (!photoRes.ok) continue;

            const contentType = photoRes.headers.get("content-type") || "image/jpeg";
            const ext = contentType.includes("png") ? "png" : contentType.includes("webp") ? "webp" : "jpg";
            const blob = await photoRes.blob();
            const buffer = new Uint8Array(await blob.arrayBuffer());

            const fileName = `places/${placeId}/${i + 1}.${ext}`;
            const { error: uploadError } = await supabase.storage
              .from("images")
              .upload(fileName, buffer, { contentType, upsert: true });

            if (uploadError) {
              console.warn(`[enrich-places] Upload failed for ${fileName}:`, uploadError.message);
              continue;
            }

            photoUrls.push(`${storageBaseUrl}/${fileName}`);
            console.log(`[enrich-places] Uploaded photo: ${fileName}`);
          } catch (photoErr) {
            console.warn(`[enrich-places] Photo download error:`, photoErr);
          }
        }

        // Update place with enriched data
        const updateData: any = {
          google_place_id: googlePlaceId,
          latitude: gPlace.geometry?.location?.lat || place.latitude,
          longitude: gPlace.geometry?.location?.lng || place.longitude,
          phone: gPlace.formatted_phone_number || place.phone,
          website: gPlace.website || place.website,
          rating: gPlace.rating || place.rating,
          types: gPlace.types || place.types,
          multilingual,
          address: gPlace.formatted_address || place.address,
          name: gPlace.name || place.name,
        };

        if (photoUrls.length > 0) {
          updateData.photos = photoUrls;
        }

        const { error: updateError } = await supabase
          .from("places")
          .update(updateData)
          .eq("id", placeId);

        if (updateError) {
          console.error(`[enrich-places] Update failed for ${placeId}:`, updateError.message);
          results.push({ placeId, name: place.name, status: "update_failed" });
        } else {
          console.log(`[enrich-places] ✅ Enriched "${place.name}" -> "${gPlace.name}" with ${photoUrls.length} photos`);
          results.push({ placeId, name: gPlace.name, status: "enriched", photos: photoUrls.length });
        }
      } catch (placeErr) {
        console.error(`[enrich-places] Error processing place ${placeId}:`, placeErr);
        results.push({ placeId, status: "error", error: String(placeErr) });
      }
    }

    const enrichedCount = results.filter((r) => r.status === "enriched").length;
    console.log(`[enrich-places] Done. ${enrichedCount}/${placeIds.length} enriched.`);

    return new Response(
      JSON.stringify({ success: true, results, enrichedCount }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("[enrich-places] Error:", error);
    return new Response(
      JSON.stringify({ success: false, error: error.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
