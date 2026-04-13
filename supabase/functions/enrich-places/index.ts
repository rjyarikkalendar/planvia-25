import { serve } from "https://deno.land/std@0.192.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.48.1";

const GOOGLE_PLACES_API_KEY = Deno.env.get("GOOGLE_PLACES_API_KEY");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");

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

      // Check if photos are from our storage
      const storageHost = SUPABASE_URL!;
      const hasStoragePhotos = place.photos && place.photos.length > 0 &&
        place.photos.every((url: string) => url.includes(storageHost) || url.includes("supabase.co/storage"));
      const hasMultilingual = place.multilingual && Object.keys(place.multilingual).length >= 2;

      // Skip only if fully enriched with storage photos
      if (place.google_place_id && hasStoragePhotos && hasMultilingual) {
        console.log(`[enrich-places] Place "${place.name}" already fully enriched, skipping`);
        results.push({ placeId, name: place.name, status: "skipped" });
        continue;
      }

      // If we have google_place_id but photos are external, skip search and go straight to details
      const needsPhotoFix = place.photos && place.photos.length > 0 && !hasStoragePhotos;
      if (needsPhotoFix) {
        console.log(`[enrich-places] Place "${place.name}" has external photo URLs, will re-fetch from Google`);
      }

      let googlePlaceId = place.google_place_id;

      // Helper: search Google Places by query
      const searchGoogleByQuery = async (query: string): Promise<string | null> => {
        console.log(`[enrich-places] Searching Google Places for: "${query}"`);
        const findPlaceUrl = `https://maps.googleapis.com/maps/api/place/findplacefromtext/json?input=${encodeURIComponent(query)}&inputtype=textquery&fields=place_id&key=${GOOGLE_PLACES_API_KEY}`;
        const searchRes = await fetch(findPlaceUrl);
        const searchData = await searchRes.json();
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

      // Get full place details
      const detailsFields = "name,formatted_address,formatted_phone_number,website,rating,geometry,photos,types,editorial_summary";
      let detailsUrl = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${googlePlaceIdFinal}&fields=${detailsFields}&language=en&key=${GOOGLE_PLACES_API_KEY}`;
      let detailsRes = await fetch(detailsUrl);
      let detailsData = await detailsRes.json();

      // If details failed (NOT_FOUND, INVALID_REQUEST etc.), re-search by name
      if (detailsData.status !== "OK" || !detailsData.result) {
        console.warn(`[enrich-places] Details failed for ${googlePlaceIdFinal}: ${detailsData.status}. Re-searching by name...`);
        const newGooglePlaceId = await searchGooglePlaceId();
        if (newGooglePlaceId && newGooglePlaceId !== googlePlaceIdFinal) {
          console.log(`[enrich-places] Found new google_place_id: ${newGooglePlaceId} (was ${googlePlaceIdFinal})`);
          detailsUrl = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${newGooglePlaceId}&fields=${detailsFields}&language=en&key=${GOOGLE_PLACES_API_KEY}`;
          detailsRes = await fetch(detailsUrl);
          detailsData = await detailsRes.json();
          googlePlaceId = newGooglePlaceId;
        }

        if (detailsData.status !== "OK" || !detailsData.result) {
          console.warn(`[enrich-places] Details still failed after re-search: ${detailsData.status}`);
          results.push({ placeId, name: place.name, status: "details_failed" });
          continue;
        }
      }

      const gPlace = detailsData.result;

      // Fetch multilingual details
      const multilingual: any = place.multilingual || {};
      multilingual.en = {
        name: gPlace.name || place.name,
        address: gPlace.formatted_address || place.address || "",
        description: gPlace.editorial_summary?.overview || multilingual.en?.description || "",
      };

      for (const lang of ["ru", "es"]) {
        const langUrl = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${googlePlaceId}&fields=name,formatted_address,editorial_summary&language=${lang}&key=${GOOGLE_PLACES_API_KEY}`;
        const langRes = await fetch(langUrl);
        const langData = await langRes.json();
        if (langData.status === "OK" && langData.result) {
          multilingual[lang] = {
            name: langData.result.name || multilingual[lang]?.name || gPlace.name,
            address: langData.result.formatted_address || multilingual[lang]?.address || "",
            description: langData.result.editorial_summary?.overview || multilingual[lang]?.description || "",
          };
        }
      }

      // Download and save photos to storage
      let photoUrls = await downloadPhotosToStorage(supabase, gPlace.photos?.slice(0, 3) || [], `places/${placeId}`, storageBaseUrl);

      // AI fallback: if no photos from Google, generate image via AI
      if (photoUrls.length === 0) {
        console.log(`[enrich-places] No Google photos for "${place.name}", asking AI to find real photos...`);
        const generatedUrl = await generatePhotoWithAI(supabase, place.name, cityContext, `places/${placeId}/ai_1`, storageBaseUrl);
        if (generatedUrl) {
          photoUrls = [generatedUrl];
          console.log(`[enrich-places] ✅ AI generated photo saved for "${place.name}"`);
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

    // Search Google Places for the city
    const findUrl = `https://maps.googleapis.com/maps/api/place/findplacefromtext/json?input=${encodeURIComponent(cityQuery)}&inputtype=textquery&fields=place_id,photos&key=${GOOGLE_PLACES_API_KEY}`;
    const findRes = await fetch(findUrl);
    const findData = await findRes.json();

    let photos: any[] = [];

    if (findData.candidates?.[0]?.place_id) {
      const cityPlaceId = findData.candidates[0].place_id;
      // Get city details with photos
      const detUrl = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${cityPlaceId}&fields=photos&key=${GOOGLE_PLACES_API_KEY}`;
      const detRes = await fetch(detUrl);
      const detData = await detRes.json();
      photos = detData.result?.photos?.slice(0, 3) || [];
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
      const photoRef = googlePhotos[i].photo_reference;
      if (!photoRef) continue;

      const photoUrl = `https://maps.googleapis.com/maps/api/place/photo?maxwidth=800&photo_reference=${photoRef}&key=${GOOGLE_PLACES_API_KEY}`;
      const photoRes = await fetch(photoUrl);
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

// ── AI fallback: ask AI to find real photo URLs from the internet ──────────
async function generatePhotoWithAI(
  supabase: any,
  placeName: string,
  cityContext: string,
  storagePath: string,
  storageBaseUrl: string
): Promise<string | null> {
  if (!LOVABLE_API_KEY) {
    console.warn("[enrich-places] LOVABLE_API_KEY not configured, skipping AI photo search");
    return null;
  }

  try {
    const query = cityContext ? `${placeName}, ${cityContext}` : placeName;
    const prompt = `Find 5 real photo URLs from the internet showing the general view of this place: "${query}". 
Requirements:
- Only real, existing URLs to images (jpg, png, webp)
- Prefer Wikipedia, Wikimedia Commons, official tourism sites
- Show the most recognizable panoramic/general view of the location
- Return ONLY a JSON array of 5 URL strings, nothing else
- Example format: ["https://example.com/photo1.jpg", "https://example.com/photo2.jpg", ...]`;

    console.log(`[enrich-places] Asking AI to find photo URLs for "${query}"...`);

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          { role: "user", content: prompt },
        ],
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      console.warn(`[enrich-places] AI photo search failed: ${response.status} - ${errText.substring(0, 200)}`);
      return null;
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content || "";
    
    // Extract JSON array of URLs from response
    const jsonMatch = content.match(/\[[\s\S]*?\]/);
    if (!jsonMatch) {
      console.warn(`[enrich-places] AI returned no URL array for "${placeName}": ${content.substring(0, 200)}`);
      return null;
    }

    let urls: string[];
    try {
      urls = JSON.parse(jsonMatch[0]);
    } catch {
      console.warn(`[enrich-places] Failed to parse AI URLs for "${placeName}"`);
      return null;
    }

    // Try each URL until one works
    for (let i = 0; i < urls.length; i++) {
      const url = urls[i];
      if (!url || typeof url !== "string" || !url.startsWith("http")) continue;

      try {
        console.log(`[enrich-places] Trying URL ${i + 1}/${urls.length}: ${url.substring(0, 100)}...`);
        const imgRes = await fetch(url, {
          headers: { "User-Agent": "Mozilla/5.0 (compatible; TravelBot/1.0)" },
          redirect: "follow",
        });
        
        if (!imgRes.ok) {
          console.log(`[enrich-places] URL ${i + 1} returned ${imgRes.status}, skipping`);
          continue;
        }

        const contentType = imgRes.headers.get("content-type") || "";
        if (!contentType.includes("image")) {
          console.log(`[enrich-places] URL ${i + 1} is not an image (${contentType}), skipping`);
          continue;
        }

        const blob = await imgRes.blob();
        if (blob.size < 5000) {
          console.log(`[enrich-places] URL ${i + 1} image too small (${blob.size} bytes), skipping`);
          continue;
        }

        const buffer = new Uint8Array(await blob.arrayBuffer());
        const ext = contentType.includes("png") ? "png" : contentType.includes("webp") ? "webp" : "jpg";
        const fileName = `${storagePath}.${ext}`;

        const { error: uploadError } = await supabase.storage
          .from("images")
          .upload(fileName, buffer, { contentType, upsert: true });

        if (uploadError) {
          console.warn(`[enrich-places] Upload failed for URL ${i + 1}: ${uploadError.message}`);
          continue;
        }

        const finalUrl = `${storageBaseUrl}/${fileName}`;
        console.log(`[enrich-places] ✅ Downloaded & uploaded real photo from URL ${i + 1}: ${fileName}`);
        return finalUrl;
      } catch (err) {
        console.log(`[enrich-places] URL ${i + 1} fetch error: ${err}`);
        continue;
      }
    }

    console.warn(`[enrich-places] All ${urls.length} AI-suggested URLs failed for "${placeName}"`);
    return null;
  } catch (err) {
    console.error("[enrich-places] AI photo search error:", err);
    return null;
  }
}
