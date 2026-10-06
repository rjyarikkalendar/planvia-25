import "../_shared/placesNewShim.ts";
import { serve } from "https://deno.land/std@0.192.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.48.1";
import { hasSerpApi, serpSearchPlace, serpPlaceDetails, serpPlacePhotos, type SerpPlace } from "../_shared/serpApi.ts";

const GOOGLE_PLACES_API_KEY = (Deno.env.get("GOOGLE_API_KEY") ?? Deno.env.get("GOOGLE_PLACES_API_KEY"));
const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Cache SerpPlace between search and details within a single request
const serpCache = new Map<string, SerpPlace>();

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    if (!GOOGLE_PLACES_API_KEY) throw new Error("GOOGLE_PLACES_API_KEY not configured");
    if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) throw new Error("Supabase config missing");

    const { placeIds, tripPlanId } = await req.json();
    if (!placeIds || !Array.isArray(placeIds) || placeIds.length === 0) {
      throw new Error("placeIds array is required");
    }

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
    const storageBaseUrl = `${SUPABASE_URL}/storage/v1/object/public/images`;

    console.log(`[enrich-places] Enriching ${placeIds.length} places, tripPlanId: ${tripPlanId || "none"}`);

    // Try to detect city context from trip plan for better Google search
    let cityContext = "";
    if (tripPlanId) {
      cityContext = await detectCityContext(supabase, tripPlanId);
      if (cityContext) console.log(`[enrich-places] City context: "${cityContext}"`);
    }

    const results = await enrichPlaces(supabase, placeIds, storageBaseUrl, cityContext);

    // After enriching places, set trip plan cover photo from first place's city
    if (tripPlanId) {
      await enrichTripPlanPhotos(supabase, tripPlanId, placeIds, storageBaseUrl);
    }

    const enrichedCount = results.filter((r: any) => r.status === "enriched").length;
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

// ── Detect city from trip plan name or existing places ────────
async function detectCityContext(supabase: any, tripPlanId: string): Promise<string> {
  try {
    // 1. Try location field first (most reliable source)
    const { data: plan } = await supabase
      .from("trip_plans")
      .select("name, location")
      .eq("id", tripPlanId)
      .single();

    if (plan?.location?.city) {
      return plan.location.city;
    }

    // 2. Try addresses of already enriched places in this plan
    const { data: links } = await supabase
      .from("trip_plan_places")
      .select("place_id, places(address, google_place_id)")
      .eq("trip_plan_id", tripPlanId)
      .limit(5);

    // Find a place with google_place_id (already enriched) and extract city from address
    const enrichedPlace = (links || []).find((l: any) => l.places?.google_place_id && l.places?.address);
    if (enrichedPlace?.places?.address) {
      // Address is usually like "Street, City, Country" — take second-to-last part
      const parts = enrichedPlace.places.address.split(",").map((s: string) => s.trim());
      if (parts.length >= 2) {
        return parts[parts.length - 2]; // City is usually second from end
      }
    }

    // Fallback: use plan name as context
    if (plan?.name) {
      return plan.name;
    }
  } catch (e) {
    console.warn("[enrich-places] Could not detect city context:", e);
  }
  return "";
}

// ── Enrich individual places ──────────────────────────────────
async function enrichPlaces(supabase: any, placeIds: string[], storageBaseUrl: string, cityContext: string) {
  const results: any[] = [];

  for (const placeId of placeIds) {
    try {
      const { data: place, error: placeError } = await supabase
        .from("places")
        .select("*")
        .eq("id", placeId)
        .single();

      if (placeError || !place) {
        console.warn(`[enrich-places] Place ${placeId} not found`);
        continue;
      }

      // RULE: if a place is in our DB with google_place_id + at least 1 photo,
      // we trust our DB completely and never go back to Google. No auto-refresh.
      // External photo URLs (rare legacy) are migrated separately by migrate-place-images,
      // not by re-running the full enrich pipeline.
      // Integrity check: only skip when core data (coords + address) is also present.
      const isComplete = place.latitude != null && place.longitude != null && !!place.address;
      if (place.google_place_id && place.photos && place.photos.length > 0 && isComplete) {
        console.log(`[enrich-places] Place "${place.name}" already in DB (gpid + photos), skipping Google calls`);
        results.push({ placeId, name: place.name, status: "skipped" });
        continue;
      }

      let googlePlaceId = place.google_place_id;

      // Helper: search for a place (SerpAPI first, Google fallback)
      const searchGoogleByQuery = async (query: string): Promise<string | null> => {
        console.log(`[enrich-places] Searching for: "${query}"`);
        if (hasSerpApi() && !(globalThis as any).__serpQuotaExhausted) {
          try {
            const p = await serpSearchPlace(query);
            if (p?.place_id) {
              serpCache.set(p.place_id, p);
              return p.place_id;
            }
          } catch (e) {
            const msg = String(e);
            if (msg.includes("429") || msg.includes("run out of searches")) {
              (globalThis as any).__serpQuotaExhausted = true;
            }
            console.warn(`[enrich-places] SerpAPI search failed, falling back to Google:`, msg);
          }
        }
        const findPlaceUrl = `https://maps.googleapis.com/maps/api/place/findplacefromtext/json?input=${encodeURIComponent(query)}&inputtype=textquery&fields=place_id&key=${GOOGLE_PLACES_API_KEY}`;
        const searchRes = await fetch(findPlaceUrl);
        const searchData = await searchRes.json();
        if (searchData.status && searchData.status !== "OK" && searchData.status !== "ZERO_RESULTS") {
          console.warn(`[enrich-places] Google findplace ${searchData.status}: ${searchData.error_message ?? ""}`);
        }
        return searchData.candidates?.[0]?.place_id || null;
      };

      // Search with city context, then fallback to name only
      const searchGooglePlaceId = async (): Promise<string | null> => {
        // Try with city context first
        if (cityContext) {
          const result = await searchGoogleByQuery(`${place.name}, ${cityContext}`);
          if (result) return result;
          console.log(`[enrich-places] Not found with city context, trying name only...`);
        }
        // Try with address context
        if (place.address) {
          const result = await searchGoogleByQuery(`${place.name} ${place.address}`);
          if (result) return result;
        }
        // Fallback: name only
        return await searchGoogleByQuery(place.name);
      };

      // If we don't have google_place_id, search for it
      if (!googlePlaceId) {
        googlePlaceId = await searchGooglePlaceId();
        if (!googlePlaceId) {
          console.warn(`[enrich-places] No Google result for "${place.name}"`);
          results.push({ placeId, name: place.name, status: "not_found" });
          continue;
        }
      } else {
        console.log(`[enrich-places] Using existing google_place_id: ${googlePlaceId} for "${place.name}"`);
      }

      const googlePlaceIdFinal = googlePlaceId!;
      // Check if another place already has this google_place_id (duplicate detection)
      const { data: existingWithGpid } = await supabase
        .from("places")
        .select("id, name, photos")
        .eq("google_place_id", googlePlaceIdFinal)
        .neq("id", placeId)
        .maybeSingle();

      if (existingWithGpid) {
        console.log(`[enrich-places] google_place_id ${googlePlaceIdFinal} already belongs to "${existingWithGpid.name}". Repointing trip_plan_places...`);
        await supabase
          .from("trip_plan_places")
          .update({ place_id: existingWithGpid.id })
          .eq("place_id", placeId);
        await supabase.from("places").delete().eq("id", placeId);
        console.log(`[enrich-places] ✅ Merged duplicate "${place.name}" -> "${existingWithGpid.name}"`);
        results.push({ placeId, name: place.name, status: "merged", mergedInto: existingWithGpid.id });
        continue;
      }

      console.log(`[enrich-places] Processing google_place_id: ${googlePlaceIdFinal} for "${place.name}"`);

      // Get full place details — try persistent cache first (Stage 2 cost optimization).
      const detailsFields = "name,formatted_address,formatted_phone_number,website,rating,geometry,photos,types,editorial_summary";
      let detailsData: any = null;
      try {
        const { getCachedPlaceDetails } = await import("../_shared/placesCache.ts");
        const cached = await getCachedPlaceDetails(googlePlaceIdFinal);
        if (cached?.data) {
          // Cache stores everything except photos (we serve photos from our own Storage).
          // Carry over previously-saved photo_reference list from places.place_details so
          // downloadPhotosToStorage still has a fresh-enough source.
          const carriedPhotos = Array.isArray(place?.place_details?.photos) ? place.place_details.photos : [];
          detailsData = { status: "OK", result: { ...cached.data, photos: carriedPhotos } };
          console.log(`[enrich-places] ✅ cache HIT for "${place.name}" (${googlePlaceIdFinal})`);
        }
      } catch (err) {
        console.warn(`[enrich-places] cache lookup failed:`, String(err));
      }

      // Try SerpAPI first if enabled (cheaper) — synthesize a Google-shaped result
      if (!detailsData && hasSerpApi()) {
        try {
          const cachedSerp = serpCache.get(googlePlaceIdFinal);
          const p = cachedSerp || await serpPlaceDetails(googlePlaceIdFinal);
          if (p) {
            const galleryUrls = p.data_id ? await serpPlacePhotos(p.data_id, 8) : [];
            const photosSynthetic: any[] = galleryUrls.map((u) => ({ _url: u }));
            if (photosSynthetic.length === 0 && p.thumbnail) photosSynthetic.push({ _url: p.thumbnail });
            detailsData = {
              status: "OK",
              result: {
                name: p.name,
                formatted_address: p.address,
                formatted_phone_number: p.phone,
                website: p.website,
                rating: p.rating,
                geometry: p.latitude != null && p.longitude != null
                  ? { location: { lat: p.latitude, lng: p.longitude } }
                  : undefined,
                types: p.types || [],
                editorial_summary: p.description ? { overview: p.description } : undefined,
                photos: photosSynthetic,
              },
            };
            console.log(`[enrich-places] ✅ SerpAPI details for "${place.name}" (${photosSynthetic.length} photos)`);
          }
        } catch (e) {
          console.warn(`[enrich-places] SerpAPI details failed, falling back to Google:`, String(e));
        }
      }

      if (!detailsData) {
        let detailsUrl = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${googlePlaceIdFinal}&fields=${detailsFields}&language=en&key=${GOOGLE_PLACES_API_KEY}`;
        const detailsRes = await fetch(detailsUrl);
        detailsData = await detailsRes.json();

        if (detailsData.status !== "OK" || !detailsData.result) {
          console.warn(`[enrich-places] Details failed for ${googlePlaceIdFinal}: ${detailsData.status}. Re-searching by name...`);
          const newGooglePlaceId = await searchGooglePlaceId();
          if (newGooglePlaceId && newGooglePlaceId !== googlePlaceIdFinal) {
            console.log(`[enrich-places] Found new google_place_id: ${newGooglePlaceId} (was ${googlePlaceIdFinal})`);
            detailsUrl = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${newGooglePlaceId}&fields=${detailsFields}&language=en&key=${GOOGLE_PLACES_API_KEY}`;
            const detailsRes2 = await fetch(detailsUrl);
            detailsData = await detailsRes2.json();
            googlePlaceId = newGooglePlaceId;
          }

          if (detailsData.status !== "OK" || !detailsData.result) {
            console.warn(`[enrich-places] Details still failed after re-search: ${detailsData.status}`);
            results.push({ placeId, name: place.name, status: "details_failed" });
            continue;
          }
        }
      }

      const gPlace = detailsData.result;

      const multilingual: any = place.multilingual || {};
      multilingual.en = {
        name: gPlace.name || place.name,
        address: gPlace.formatted_address || place.address || "",
        description: gPlace.editorial_summary?.overview || multilingual.en?.description || "",
      };

      // Photos: support both Google (photo_reference) and SerpAPI (direct _url).
      const { maxPhotosForTypes, photosUnchanged } = await import("../_shared/photoLimits.ts");
      const photoLimit = maxPhotosForTypes(gPlace.types);
      const freshPhotos = (gPlace.photos || []).slice(0, photoLimit);
      const refOrUrl = (p: any) => p?.photo_reference || p?._url;
      const freshRefs = freshPhotos.map(refOrUrl).filter(Boolean);
      const storedRefs = (place?.place_details?.photos || []).slice(0, photoLimit).map(refOrUrl).filter(Boolean);
      const existingUrls: string[] = Array.isArray(place?.photos) ? place.photos : [];
      let photoUrls: string[];
      if (photosUnchanged(storedRefs, freshRefs) && existingUrls.length >= freshRefs.length) {
        photoUrls = existingUrls.slice(0, freshRefs.length);
        console.log(`[enrich-places] ♻️  reusing ${photoUrls.length} stored photos for "${place.name}" (refs unchanged)`);
      } else {
        photoUrls = await downloadPhotosToStorage(supabase, freshPhotos, `places/${placeId}`, storageBaseUrl);
      }

      // Fallback: if no photos from Google, search real photos via Wikimedia/AI
      if (photoUrls.length === 0) {
        console.log(`[enrich-places] No Google photos for "${place.name}", searching for real photos...`);
        const foundUrl = await findPhotoFallback(supabase, place.name, cityContext, `places/${placeId}/ai_1`, storageBaseUrl);
        if (foundUrl) {
          photoUrls = [foundUrl];
          console.log(`[enrich-places] ✅ Found real photo for "${place.name}"`);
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
      if (updateData.latitude != null && updateData.longitude != null) {
        updateData.needs_geocoding = false;
      }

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

  return results;
}

// ── Enrich trip plan with cover photos ────────────────────────
async function enrichTripPlanPhotos(supabase: any, tripPlanId: string, placeIds: string[], storageBaseUrl: string) {
  try {
    console.log(`[enrich-places] Enriching trip plan ${tripPlanId} cover photos`);

    // Get the first place to determine the city
    const { data: firstLink } = await supabase
      .from("trip_plan_places")
      .select("place_id, places(name, address, latitude, longitude)")
      .eq("trip_plan_id", tripPlanId)
      .order("day_number")
      .order("order_number")
      .limit(1)
      .single();

    if (!firstLink?.places) {
      console.warn("[enrich-places] No places found for trip plan, skipping cover photo");
      return;
    }

    const place = firstLink.places as any;
    // Extract city name from address (usually the city is in the address)
    const cityQuery = place.address
      ? place.address.split(",").slice(-2).join(",").trim()
      : place.name;

    console.log(`[enrich-places] Searching city photo for: "${cityQuery}"`);

    let photos: any[] = [];

    // Try SerpAPI first
    if (hasSerpApi()) {
      try {
        const p = await serpSearchPlace(cityQuery);
        if (p?.data_id) {
          const urls = await serpPlacePhotos(p.data_id, 3);
          photos = urls.map((u) => ({ _url: u }));
        } else if (p?.thumbnail) {
          photos = [{ _url: p.thumbnail }];
        }
      } catch (e) {
        console.warn(`[enrich-places] SerpAPI city photos failed:`, String(e));
      }
    }

    if (photos.length === 0) {
      const findUrl = `https://maps.googleapis.com/maps/api/place/findplacefromtext/json?input=${encodeURIComponent(cityQuery)}&inputtype=textquery&fields=place_id,photos&key=${GOOGLE_PLACES_API_KEY}`;
      const findRes = await fetch(findUrl);
      const findData = await findRes.json();

      if (findData.candidates?.[0]?.place_id) {
        const cityPlaceId = findData.candidates[0].place_id;
        const detUrl = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${cityPlaceId}&fields=photos&key=${GOOGLE_PLACES_API_KEY}`;
        const detRes = await fetch(detUrl);
        const detData = await detRes.json();
        photos = detData.result?.photos?.slice(0, 3) || [];
      }
    }


    if (photos.length === 0) {
      console.warn("[enrich-places] No city photos found for trip plan cover");
      return;
    }

    // Download city photos to storage under trip_plans folder
    const photoUrls = await downloadPhotosToStorage(supabase, photos, `trip_plans/${tripPlanId}`, storageBaseUrl);

    if (photoUrls.length > 0) {
      const { error } = await supabase
        .from("trip_plans")
        .update({ photos: photoUrls })
        .eq("id", tripPlanId);

      if (error) {
        console.error("[enrich-places] Failed to update trip plan photos:", error.message);
      } else {
        console.log(`[enrich-places] ✅ Trip plan ${tripPlanId} cover set with ${photoUrls.length} photos`);
      }
    }
  } catch (err) {
    console.error("[enrich-places] Error enriching trip plan photos:", err);
  }
}

// ── Download Google photos to Supabase Storage ────────────────
async function downloadPhotosToStorage(
  supabase: any,
  googlePhotos: any[],
  storagePath: string,
  storageBaseUrl: string
): Promise<string[]> {
  const photoUrls: string[] = [];

  for (let i = 0; i < googlePhotos.length; i++) {
    try {
      const p = googlePhotos[i] || {};
      const directUrl: string | undefined = p._url;
      const photoRef: string | undefined = p.photo_reference;
      if (!directUrl && !photoRef) continue;

      const photoUrl = directUrl
        || `https://maps.googleapis.com/maps/api/place/photo?maxwidth=800&photo_reference=${photoRef}&key=${GOOGLE_PLACES_API_KEY}`;
      const photoRes = await fetch(photoUrl, {
        headers: directUrl ? { "User-Agent": "PlanVia TravelBot/1.0" } : undefined,
        redirect: "follow",
      });
      if (!photoRes.ok) continue;

      const contentType = photoRes.headers.get("content-type") || "image/jpeg";
      const ext = contentType.includes("png") ? "png" : contentType.includes("webp") ? "webp" : "jpg";
      const blob = await photoRes.blob();
      const buffer = new Uint8Array(await blob.arrayBuffer());

      const fileName = `${storagePath}/${i + 1}.${ext}`;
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

  return photoUrls;
}

// ── Fallback: search real photos via Wikimedia, then ask AI for real URLs ──
async function findPhotoFallback(
  supabase: any,
  placeName: string,
  cityContext: string,
  storagePath: string,
  storageBaseUrl: string
): Promise<string | null> {
  // Strategy 1: Wikimedia Commons
  const queries = [
    cityContext ? `${placeName} ${cityContext}` : placeName,
    placeName,
    placeName.split(/\s+/).slice(0, 3).join(" ") + (cityContext ? ` ${cityContext}` : ""),
  ];
  const uniqueQueries = [...new Set(queries)];

  for (const query of uniqueQueries) {
    const result = await searchWikimediaCommons(supabase, query, storagePath, storageBaseUrl, placeName);
    if (result) return result;
  }

  // Strategy 2: Ask AI to find real image URLs on the internet
  console.log(`[enrich-places] No Wikimedia photos for "${placeName}", asking AI to find real URLs...`);
  return await searchPhotoUrlsViaAI(supabase, placeName, cityContext, storagePath, storageBaseUrl);
}

async function searchPhotoUrlsViaAI(
  supabase: any,
  placeName: string,
  cityContext: string,
  storagePath: string,
  storageBaseUrl: string
): Promise<string | null> {
  if (!LOVABLE_API_KEY) {
    console.warn("[enrich-places] LOVABLE_API_KEY not set, cannot search via AI");
    return null;
  }

  try {
    const location = cityContext ? `${placeName}, ${cityContext}` : placeName;

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          {
            role: "user",
            content: `Find 5 direct URLs to real photographs of the place "${location}". 
Requirements:
- URLs must point directly to image files (ending in .jpg, .jpeg, .png, .webp or containing image content-type)
- Prefer images from Wikipedia, Wikimedia Commons, official tourism sites, or well-known travel platforms
- Images should show the general exterior view of this place
- Do NOT generate or create images, only find existing ones on the internet
- Respond with ONLY a JSON array of 5 strings, nothing else. Example: ["https://example.com/photo1.jpg","https://example.com/photo2.jpg","https://example.com/photo3.jpg","https://example.com/photo4.jpg","https://example.com/photo5.jpg"]`
          },
        ],
      }),
    });

    if (!response.ok) {
      console.warn(`[enrich-places] AI URL search failed: ${response.status}`);
      return null;
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content || "";
    console.log(`[enrich-places] AI URL search response: ${content.substring(0, 500)}`);

    // Parse JSON array from response
    let urls: string[] = [];
    try {
      // Try to extract JSON array from the response
      const jsonMatch = content.match(/\[[\s\S]*?\]/);
      if (jsonMatch) {
        urls = JSON.parse(jsonMatch[0]);
      }
    } catch {
      console.warn("[enrich-places] Failed to parse AI URL response as JSON");
      return null;
    }

    if (!Array.isArray(urls) || urls.length === 0) {
      console.warn("[enrich-places] AI returned no URLs");
      return null;
    }

    // Try each URL: download, validate, upload to storage
    for (const url of urls) {
      if (typeof url !== "string" || !url.startsWith("http")) continue;
      try {
        const imgRes = await fetch(url, {
          headers: { "User-Agent": "PlanVia TravelBot/1.0 (https://planvia.com)" },
          redirect: "follow",
        });
        if (!imgRes.ok) continue;

        const contentType = imgRes.headers.get("content-type") || "";
        if (!contentType.startsWith("image/")) continue;

        const blob = await imgRes.blob();
        if (blob.size < 5000) continue; // too small, likely a placeholder

        const buffer = new Uint8Array(await blob.arrayBuffer());
        const ext = contentType.includes("png") ? "png" : contentType.includes("webp") ? "webp" : "jpg";
        const fileName = `${storagePath}.${ext}`;

        const { error: uploadError } = await supabase.storage
          .from("images")
          .upload(fileName, buffer, { contentType, upsert: true });
        if (uploadError) {
          console.warn(`[enrich-places] Upload failed: ${uploadError.message}`);
          continue;
        }

        const finalUrl = `${storageBaseUrl}/${fileName}`;
        console.log(`[enrich-places] ✅ AI-found photo for "${placeName}": ${url.substring(0, 100)}`);
        return finalUrl;
      } catch (e) {
        console.warn(`[enrich-places] Failed to download ${url.substring(0, 80)}: ${e}`);
        continue;
      }
    }

    console.warn(`[enrich-places] None of the AI-suggested URLs were valid for "${placeName}"`);
    return null;
  } catch (err) {
    console.error("[enrich-places] AI URL search error:", err);
    return null;
  }
}

async function searchWikimediaCommons(
  supabase: any,
  query: string,
  storagePath: string,
  storageBaseUrl: string,
  placeName: string
): Promise<string | null> {
  try {
    console.log(`[enrich-places] Searching Wikimedia Commons for "${query}"...`);
    const searchUrl = `https://commons.wikimedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&srnamespace=6&srlimit=10&format=json&origin=*`;
    const searchRes = await fetch(searchUrl);
    if (!searchRes.ok) return null;

    const searchData = await searchRes.json();
    const results = searchData.query?.search || [];
    if (results.length === 0) return null;

    const titles = results
      .map((r: any) => r.title)
      .filter((t: string) => /\.(jpg|jpeg|png|webp)$/i.test(t))
      .slice(0, 5);
    if (titles.length === 0) return null;

    const infoUrl = `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(titles.join("|"))}&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=800&format=json&origin=*`;
    const infoRes = await fetch(infoUrl);
    if (!infoRes.ok) return null;

    const infoData = await infoRes.json();
    const pages = Object.values(infoData.query?.pages || {}) as any[];

    for (const page of pages) {
      const imgInfo = page.imageinfo?.[0];
      if (!imgInfo) continue;
      const imgUrl = imgInfo.thumburl || imgInfo.url;
      const mime = imgInfo.mime || "image/jpeg";
      if (!mime.startsWith("image/")) continue;

      try {
        const imgRes = await fetch(imgUrl, {
          headers: { "User-Agent": "PlanVia TravelBot/1.0 (https://planvia.com)" },
        });
        if (!imgRes.ok) continue;

        const blob = await imgRes.blob();
        if (blob.size < 5000) continue;

        const buffer = new Uint8Array(await blob.arrayBuffer());
        const ext = mime.includes("png") ? "png" : mime.includes("webp") ? "webp" : "jpg";
        const fileName = `${storagePath}.${ext}`;

        const { error: uploadError } = await supabase.storage
          .from("images")
          .upload(fileName, buffer, { contentType: mime, upsert: true });
        if (uploadError) continue;

        const finalUrl = `${storageBaseUrl}/${fileName}`;
        console.log(`[enrich-places] ✅ Wikimedia photo for "${placeName}": ${fileName}`);
        return finalUrl;
      } catch {
        continue;
      }
    }
    return null;
  } catch {
    return null;
  }
}
