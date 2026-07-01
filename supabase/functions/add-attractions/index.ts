
import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.48.1";
import {
  type LocationContext,
  type LocationType,
  verifyPlaceInLocation,
  locationPromptClause,
} from "../_shared/locationValidator.ts";

const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");
const GOOGLE_PLACES_API_KEY = (Deno.env.get("GOOGLE_API_KEY") ?? Deno.env.get("GOOGLE_PLACES_API_KEY"));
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
    const { tripPlanId, language = "en", existingPlaceNames = [], destination, startDay = 1, daysToAdd = 2 } = await req.json();

    if (!tripPlanId) {
      return new Response(JSON.stringify({ success: false, error: "tripPlanId is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!);
    const storageBaseUrl = `${SUPABASE_URL}/storage/v1/object/public/images`;

    // Load real location + type from trip_plans
    const { data: planRow } = await supabase
      .from("trip_plans")
      .select("location, name, location_type, location_radius_km, location_region")
      .eq("id", tripPlanId)
      .maybeSingle();

    const loc = (planRow?.location || {}) as { city?: string; country?: string; continent?: string; region?: string };
    const cityName = (loc.city || "").trim();
    const countryName = (loc.country || "").trim();
    const continentName = (loc.continent || "").trim();
    const regionName = (planRow?.location_region || loc.region || "").trim();
    const locationLabel = [cityName, regionName, countryName].filter(Boolean).join(", ") || destination || planRow?.name || "";
    const effectiveDestination = locationLabel || destination || "";

    const locationCtx: LocationContext = {
      type: (planRow?.location_type as LocationType) || (cityName ? "city" : countryName ? "country" : continentName ? "continent" : "unknown"),
      city: cityName || undefined,
      region: regionName || undefined,
      country: countryName || undefined,
      continent: continentName || undefined,
    };
    console.log(`[add-attractions] Effective destination: "${effectiveDestination}", ctx:`, locationCtx);

    const tripPlanContext = await getTripPlanContext(supabase, tripPlanId, effectiveDestination, existingPlaceNames);

    console.log(
      `[add-attractions] Adding ${daysToAdd} days to plan ${tripPlanId}, startDay=${startDay}, existingNames=${tripPlanContext.existingPlaceNames.length}, existingGoogleIds=${tripPlanContext.existingGooglePlaceIds.size}`
    );

    // Generate new places via AI
    const prompt = formatPrompt(effectiveDestination, language, tripPlanContext.existingPlaceNames, daysToAdd, locationCtx);
    const aiResponse = await callOpenAI(prompt, language);

    if (!aiResponse.success) {
      return new Response(JSON.stringify(aiResponse), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let parsedContent = aiResponse.content;
    if (typeof parsedContent === "string") {
      try { parsedContent = JSON.parse(parsedContent); } catch {
        return new Response(JSON.stringify({ success: false, error: "Failed to parse AI response" }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    if (!parsedContent?.data || !Array.isArray(parsedContent.data) || parsedContent.data.length === 0) {
      return new Response(JSON.stringify({ success: false, error: "AI generated an empty response" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    parsedContent = await ensureUniqueAttractions(parsedContent, {
      destination: effectiveDestination,
      locationCtx,
      language,
      existingPlaceNames: tripPlanContext.existingPlaceNames,
      existingGooglePlaceIds: tripPlanContext.existingGooglePlaceIds,
    });

    if (parsedContent.data.length === 0) {
      return new Response(JSON.stringify({ success: false, error: "All suggested places were duplicates or no valid alternatives were found" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Proximity optimization
    if (GOOGLE_PLACES_API_KEY) {
      try {
        parsedContent = await optimizePlanByProximity(parsedContent);
      } catch (err) {
        console.warn("[add-attractions] Proximity optimization failed:", getErrorMessage(err));
      }
    }

    // Insert places directly into the existing plan (NO new plan created)
    const allPlaceIds = new Set<string>();
    const addedPlaces: { name: string; dayNumber: number }[] = [];
    const currentPlanGooglePlaceIds = new Set(tripPlanContext.existingGooglePlaceIds);
    const currentPlanPlaceIds = new Set(tripPlanContext.existingPlanPlaceIds);

    for (const dayData of parsedContent.data) {
      const actualDay = startDay + (dayData.day - 1);

      for (let i = 0; i < dayData.places.length; i++) {
        const placeData = dayData.places[i];
        const isRepeatable = isRepeatableType(placeData.name || "", placeData.types || []);
        const resolvedGooglePlaceId = placeData.resolved_google_place_id || await findGooglePlaceId(placeData.name, effectiveDestination);

        if (!isRepeatable && resolvedGooglePlaceId && currentPlanGooglePlaceIds.has(resolvedGooglePlaceId)) {
          console.log(`[add-attractions] Skipping duplicate after fallback: "${placeData.name}" (${resolvedGooglePlaceId})`);
          continue;
        }

        // Find or create place
        let placeId: string;
        let existing: { id: string; google_place_id: string | null; photos: string[] | null } | null = null;

        if (resolvedGooglePlaceId) {
          const { data: existingByGoogleId } = await supabase
            .from('places')
            .select('id, google_place_id, photos')
            .eq('google_place_id', resolvedGooglePlaceId)
            .maybeSingle();
          existing = existingByGoogleId;
        }

        if (!existing) {
          const { data: existingByName } = await supabase
            .from('places')
            .select('id, google_place_id, photos')
            .eq('name', placeData.name)
            .maybeSingle();

          if (existingByName && (!resolvedGooglePlaceId || !existingByName.google_place_id || existingByName.google_place_id === resolvedGooglePlaceId)) {
            existing = existingByName;
          }
        }

        if (existing) {
          placeId = existing.id;
          if (!existing.google_place_id || !existing.photos || existing.photos.length === 0) {
            allPlaceIds.add(placeId);
          }
        } else {
          let lat: number | null = null;
          let lng: number | null = null;
          if (GOOGLE_PLACES_API_KEY) {
            const coords = await geocodePlace(placeData.name, effectiveDestination);
            if (coords) { lat = coords.lat; lng = coords.lng; }
          }

          const { data: newPlace, error } = await supabase
            .from('places')
            .insert({
              google_place_id: resolvedGooglePlaceId,
              name: placeData.name,
              types: placeData.types || [],
              description: placeData.description || '',
              latitude: lat,
              longitude: lng,
              needs_geocoding: !lat,
            })
            .select()
            .single();

          if (error || !newPlace) {
            const { data: fallback } = await supabase.from('places').select('id').eq('name', placeData.name).maybeSingle();
            if (fallback) { placeId = fallback.id; } else {
              console.warn(`[add-attractions] Failed to create place "${placeData.name}": ${error?.message}`);
              continue;
            }
          } else {
            placeId = newPlace.id;
            allPlaceIds.add(placeId);
          }
        }

        if (!isRepeatable && currentPlanPlaceIds.has(placeId)) {
          console.log(`[add-attractions] Skipping existing linked place: "${placeData.name}" (${placeId})`);
          continue;
        }

        // Link to existing plan
        const { error: linkError } = await supabase
          .from('trip_plan_places')
          .insert({
            trip_plan_id: tripPlanId,
            place_id: placeId,
            day_number: actualDay,
            order_number: i + 1,
          });

        if (linkError) {
          console.warn(`[add-attractions] Link error for "${placeData.name}": ${linkError.message}`);
        } else {
          addedPlaces.push({ name: placeData.name, dayNumber: actualDay });
          if (!isRepeatable) {
            currentPlanPlaceIds.add(placeId);
            if (resolvedGooglePlaceId) currentPlanGooglePlaceIds.add(resolvedGooglePlaceId);
          }
        }
      }
    }

    console.log(`[add-attractions] Added ${addedPlaces.length} places to plan ${tripPlanId}`);

    // Enrich new places inline
    const placeIdsArr = Array.from(allPlaceIds);
    if (placeIdsArr.length > 0) {
      console.log(`[add-attractions] Enriching ${placeIdsArr.length} places...`);
      try {
        await enrichPlacesInline(supabase, placeIdsArr, storageBaseUrl);

        // Replace places without photos
        await replacePlacesWithoutPhotos(supabase, tripPlanId, effectiveDestination, language, storageBaseUrl);
      } catch (err) {
        console.warn("[add-attractions] Enrichment failed (non-blocking):", getErrorMessage(err));
      }
    }

    // Translate new places
    try {
      const translateUrl = `${SUPABASE_URL}/functions/v1/translate-plan`;
      const translateRes = await fetch(translateUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
        },
        body: JSON.stringify({ planId: tripPlanId }),
      });
      await translateRes.json();
    } catch (err) {
      console.warn("[add-attractions] Translation failed:", getErrorMessage(err));
    }

    return new Response(JSON.stringify({
      success: true,
      addedPlaces: addedPlaces.length,
      placeIds: placeIdsArr,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("[add-attractions] Error:", error);
    return new Response(
      JSON.stringify({ success: false, error: getErrorMessage(error) }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});

// ── Prompt ───────────────────────────────────────────────────
function formatPrompt(destination: string, language: string, existingPlaceNames: string[], daysToAdd: number, locationCtx: LocationContext) {
  const langName = { ru: "Russian", en: "English", es: "Spanish" }[language] || "English";

  const exclusionBlock = existingPlaceNames.length > 0
    ? `\n- CRITICAL EXCLUSION RULE: The following places are ALREADY in the plan. Do NOT include any of them (except restaurants/cafes/beaches which CAN repeat):\n${existingPlaceNames.map(n => `  • "${n}"`).join("\n")}\n`
    : "";

  const locationLine = locationPromptClause(locationCtx)
    || `STRICT LOCATION REQUIREMENT: Every place MUST be physically located in "${destination}".`;

  return `
Create ${daysToAdd} additional days for a trip to "${destination}". Include interesting NEW attractions that are not yet in the plan.

${locationLine}

Requirements:
- 3 to 5 places per day (mix of attractions, restaurants/cafes, and experiences)
- Each day MUST have exactly 1 restaurant or cafe
- The remaining 2-4 places should be: museums, landmarks, parks, markets, attractions, aquariums, zoos, viewpoints, neighborhoods, etc.
- IMPORTANT: Unique attractions rule — museums, landmarks, parks MUST NOT repeat. Beaches and restaurants/cafes CAN repeat.
- IMPORTANT: Geographic proximity rule — within each day, all places MUST be within 30 km of each other.${exclusionBlock}
- Total days: ${daysToAdd}
- Keep descriptions short (1-2 sentences)
- Use REAL, existing place names that can be found on Google Maps
- Order places logically (morning to evening)

CRITICAL — BACKUP PLACES: For EACH day, also provide a "backup_places" array with EXACTLY 5 additional REAL alternatives that satisfy ALL the same rules. They will be used to replace any main place that fails our location/quality verification.

ALL text content MUST be in ${langName} language.

Respond ONLY in JSON:
{
  "type": "plan",
  "data": [
    {
      "day": 1,
      "places": [
        { "name": "Exact real place name in ${langName}", "types": ["tourist_attraction"], "description": "Short description in ${langName}" }
      ],
      "backup_places": [
        { "name": "Exact real backup place name in ${langName}", "types": ["tourist_attraction"], "description": "Short description in ${langName}" }
      ]
    }
  ]
}
`;
}

// ── OpenAI ───────────────────────────────────────────────────
function getSystemPrompt(language: string): string {
  const prompts: Record<string, string> = {
    ru: "Ты профессиональный планировщик путешествий. Отвечай ТОЛЬКО в валидном JSON формате, без дополнительного текста, без markdown блоков.",
    en: "You are a professional travel planner. Respond ONLY in valid JSON format, no additional text, no markdown blocks.",
    es: "Eres un planificador de viajes profesional. Responde SOLO en formato JSON válido, sin texto adicional, sin bloques markdown.",
  };
  return prompts[language] || prompts.en;
}

async function callOpenAI(prompt: string, language: string) {
  if (!OPENAI_API_KEY) throw new Error("OPENAI_API_KEY is not configured");

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: getSystemPrompt(language) },
        { role: "user", content: prompt }
      ],
      max_tokens: 8000,
      temperature: 0.3,
      response_format: { type: "json_object" },
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`OpenAI API returned ${response.status}: ${error}`);
  }

  const data = await response.json();
  const content = data.choices?.[0]?.message?.content;
  if (data.choices?.[0]?.finish_reason === "length") {
    throw new Error("AI response truncated");
  }
  if (!content) throw new Error("Invalid response from OpenAI");

  try {
    return { success: true, content: JSON.parse(content), model: "gpt-4o-mini" };
  } catch {
    return { success: true, content, model: "gpt-4o-mini" };
  }
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function normalizePlaceName(name: string): string {
  return name.toLowerCase().replace(/\s+/g, " ").trim();
}

function isRepeatableType(name: string, types: string[] = []): boolean {
  const lower = name.toLowerCase();
  const typeList = types.map((type) => type.toLowerCase());
  const keywords = [
    "restaurant", "cafe", "coffee", "bar", "pub", "bistro", "eatery", "diner", "grill",
    "kitchen", "pizzeria", "bakery", "buffet", "canteen", "tavern", "food court",
    "beach", "shore", "coast", "seaside", "playa",
    "ресторан", "кафе", "бар", "паб", "бистро", "столовая", "пляж", "берег", "побережье",
  ];
  const repeatableTypes = ["restaurant", "cafe", "food", "bar", "bakery", "meal_takeaway", "beach"];
  return keywords.some((kw) => lower.includes(kw)) || typeList.some((type) => repeatableTypes.includes(type));
}

async function findGooglePlaceId(placeName: string, destination: string): Promise<string | null> {
  if (!GOOGLE_PLACES_API_KEY || !placeName) return null;

  try {
    const query = destination ? `${placeName}, ${destination}` : placeName;
    const url = `https://maps.googleapis.com/maps/api/place/findplacefromtext/json?input=${encodeURIComponent(query)}&inputtype=textquery&fields=place_id&key=${GOOGLE_PLACES_API_KEY}`;
    const response = await fetch(url);
    const data = await response.json();
    return data.candidates?.[0]?.place_id || null;
  } catch (error) {
    console.warn(`[add-attractions] Failed to resolve google_place_id for "${placeName}":`, getErrorMessage(error));
    return null;
  }
}

function normalizeForMatch(s: string): string {
  return (s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9а-яё\s]/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Verify that a Google place is physically located in the expected city/country.
 * Returns true if location matches OR if we cannot determine (fail-open to avoid false negatives).
 */
async function verifyPlaceInCity(googlePlaceId: string, city: string, country: string): Promise<boolean> {
  if (!GOOGLE_PLACES_API_KEY || !googlePlaceId) return true;
  if (!city && !country) return true;

  try {
    const url = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${googlePlaceId}&fields=address_components,formatted_address&key=${GOOGLE_PLACES_API_KEY}`;
    const res = await fetch(url);
    const data = await res.json();
    if (data.status !== "OK" || !data.result) return true;

    const components: any[] = data.result.address_components || [];
    const formatted: string = (data.result.formatted_address || "").toString();

    const cityNorm = normalizeForMatch(city);
    const countryNorm = normalizeForMatch(country);
    const formattedNorm = normalizeForMatch(formatted);

    const componentValues = components.flatMap((c) => [c.long_name, c.short_name]).filter(Boolean).map(normalizeForMatch);

    const cityMatch = !cityNorm || componentValues.some((v) => v === cityNorm || v.includes(cityNorm)) || formattedNorm.includes(cityNorm);
    const countryMatch = !countryNorm || componentValues.some((v) => v === countryNorm || v.includes(countryNorm)) || formattedNorm.includes(countryNorm);

    return cityMatch && countryMatch;
  } catch (err) {
    console.warn(`[add-attractions] verifyPlaceInCity error for ${googlePlaceId}:`, getErrorMessage(err));
    return true;
  }
}

async function getTripPlanContext(supabase: any, tripPlanId: string, destination: string, existingPlaceNames: string[]) {
  const { data: links, error } = await supabase
    .from("trip_plan_places")
    .select("place_id, places(id, name, google_place_id, types)")
    .eq("trip_plan_id", tripPlanId);

  if (error) {
    throw new Error(`Failed to load existing trip plan places: ${error.message}`);
  }

  const mergedNames = new Map<string, string>();
  const existingGooglePlaceIds = new Set<string>();
  const existingPlanPlaceIds = new Set<string>();

  for (const name of existingPlaceNames) {
    if (!name) continue;
    mergedNames.set(normalizePlaceName(name), name.trim());
  }

  for (const link of links || []) {
    if (link.place_id) existingPlanPlaceIds.add(link.place_id);
    const place = link.places;
    if (!place?.name) continue;

    mergedNames.set(normalizePlaceName(place.name), place.name);

    if (place.google_place_id) {
      existingGooglePlaceIds.add(place.google_place_id);
      continue;
    }

    if (!isRepeatableType(place.name, place.types || [])) {
      const resolvedGooglePlaceId = await findGooglePlaceId(place.name, destination);
      if (resolvedGooglePlaceId) existingGooglePlaceIds.add(resolvedGooglePlaceId);
    }
  }

  return {
    existingPlaceNames: Array.from(mergedNames.values()),
    existingGooglePlaceIds,
    existingPlanPlaceIds,
  };
}

function formatAlternativePlacesPrompt(
  place: { name: string; types?: string[]; description?: string },
  destination: string,
  language: string,
  existingPlaceNames: string[],
  city = "",
  country = "",
  reason: "duplicate" | "wrong_location" = "duplicate"
) {
  const langName = { ru: "Russian", en: "English", es: "Spanish" }[language] || "English";
  const typeHint = place.types?.length ? place.types.join(", ") : "tourist_attraction";

  const reasonLine = reason === "wrong_location"
    ? `The place "${place.name}" is forbidden because it is NOT located in ${city || destination}${country ? `, ${country}` : ""}.`
    : `The place "${place.name}" for destination "${destination}" is forbidden because it already exists in the current trip plan or resolves to the same Google place ID.`;

  const locationLine = city || country
    ? `STRICT LOCATION REQUIREMENT: Every alternative MUST be physically located in ${city ? `the city of ${city}` : ""}${city && country ? ", " : ""}${country || ""}. Do NOT suggest places from any other city or country.`
    : `STRICT LOCATION REQUIREMENT: Every alternative MUST be physically located in "${destination}".`;

  return `
${reasonLine}

${locationLine}

Suggest EXACTLY 5 different REAL alternatives that are searchable on Google Maps and are NOT in the exclusion list.

Original place:
- Name: "${place.name}"
- Preferred type: ${typeHint}
- Existing description: "${place.description || ""}"

Forbidden existing place names in the current trip plan:
${existingPlaceNames.map((name) => `- "${name}"`).join("\n")}

Requirements:
- Return 5 DIFFERENT alternatives
- Every alternative must be a REAL place on Google Maps located in ${city || destination}
- Every alternative must be clearly different from every forbidden place above
- Keep the same general category as the original place
- Do NOT return markdown
- All text must be in ${langName}

Respond ONLY in valid JSON:
{
  "alternatives": [
    {
      "name": "Exact real place name in ${langName}",
      "types": ["tourist_attraction"],
      "description": "Short description in ${langName}"
    }
  ]
}`;
}

async function requestAlternativePlaces(
  place: { name: string; types?: string[]; description?: string },
  destination: string,
  language: string,
  existingPlaceNames: string[],
  city = "",
  country = "",
  reason: "duplicate" | "wrong_location" = "duplicate"
): Promise<any[]> {
  const aiResponse = await callOpenAI(
    formatAlternativePlacesPrompt(place, destination, language, existingPlaceNames, city, country, reason),
    language
  );

  if (!aiResponse.success) return [];

  const content = aiResponse.content;
  const alternatives = Array.isArray(content?.alternatives)
    ? content.alternatives
    : Array.isArray(content)
      ? content
      : [];

  return alternatives
    .filter((item: any) => item?.name)
    .slice(0, 5)
    .map((item: any) => ({
      name: item.name,
      types: Array.isArray(item.types) ? item.types : [],
      description: item.description || "",
    }));
}

async function ensureUniqueAttractions(
  parsedContent: any,
  options: {
    destination: string;
    locationCtx: LocationContext;
    language: string;
    existingPlaceNames: string[];
    existingGooglePlaceIds: Set<string>;
  }
) {
  const blockedNames = new Set(options.existingPlaceNames.map((name) => normalizePlaceName(name)).filter(Boolean));
  const blockedGooglePlaceIds = new Set(options.existingGooglePlaceIds);
  const city = options.locationCtx.city || "";
  const country = options.locationCtx.country || "";
  const dedupedDays: any[] = [];
  let duplicateCount = 0;
  let wrongLocationCount = 0;
  let replacedCount = 0;
  let removedCount = 0;

  for (const day of parsedContent.data || []) {
    const uniquePlaces: any[] = [];

    for (const place of day.places || []) {
      const placeName = place?.name || "";
      if (!placeName) continue;

      const repeatable = isRepeatableType(placeName, place.types || []);
      const normalizedName = normalizePlaceName(placeName);

      const resolvedGooglePlaceId = await findGooglePlaceId(placeName, options.destination);

      // Verify city/country match (skip for repeatables since they're generic)
      const inCity = repeatable
        ? true
        : (resolvedGooglePlaceId ? (await verifyPlaceInLocation(resolvedGooglePlaceId, options.locationCtx)).ok : true);

      const isDuplicate = !repeatable && (
        blockedNames.has(normalizedName) ||
        (!!resolvedGooglePlaceId && blockedGooglePlaceIds.has(resolvedGooglePlaceId))
      );

      if (!isDuplicate && inCity) {
        uniquePlaces.push({ ...place, resolved_google_place_id: resolvedGooglePlaceId });
        if (!repeatable) {
          blockedNames.add(normalizedName);
          if (resolvedGooglePlaceId) blockedGooglePlaceIds.add(resolvedGooglePlaceId);
        }
        continue;
      }

      const reason: "duplicate" | "wrong_location" = !inCity ? "wrong_location" : "duplicate";
      if (reason === "wrong_location") {
        wrongLocationCount += 1;
        console.log(`[add-attractions] Wrong location for "${placeName}" (${resolvedGooglePlaceId}) — not in ${city}/${country}, requesting 5 alternatives`);
      } else {
        duplicateCount += 1;
        console.log(`[add-attractions] Duplicate detected for "${placeName}"${resolvedGooglePlaceId ? ` (${resolvedGooglePlaceId})` : ""}, requesting 5 alternatives`);
      }

      // Up to 2 rounds of 5 alternatives each (= 10 total attempts)
      let selectedAlternative: any = null;
      const triedNames = new Set<string>();

      for (let round = 0; round < 2 && !selectedAlternative; round++) {
        const exclusionList = Array.from(blockedNames)
          .map((name) => options.existingPlaceNames.find((o) => normalizePlaceName(o) === name) || name)
          .concat(Array.from(triedNames));

        const alternatives = await requestAlternativePlaces(
          place,
          options.destination,
          options.language,
          exclusionList,
          city,
          country,
          reason
        );

        for (const alternative of alternatives) {
          if (!alternative?.name) continue;

          const alternativeName = alternative.name;
          const alternativeNormalizedName = normalizePlaceName(alternativeName);
          triedNames.add(alternativeName);
          if (blockedNames.has(alternativeNormalizedName)) continue;

          const alternativeGooglePlaceId = await findGooglePlaceId(alternativeName, options.destination);
          if (!alternativeGooglePlaceId) continue;
          if (blockedGooglePlaceIds.has(alternativeGooglePlaceId)) continue;

          // Verify location for alternative (city/region/country/continent depending on plan type)
          const altInCity = (await verifyPlaceInLocation(alternativeGooglePlaceId, options.locationCtx)).ok;
          if (!altInCity) {
            console.log(`[add-attractions] Alternative "${alternativeName}" rejected — not in ${city}/${country}`);
            continue;
          }

          selectedAlternative = {
            ...alternative,
            resolved_google_place_id: alternativeGooglePlaceId,
          };
          break;
        }
      }

      if (!selectedAlternative) {
        removedCount += 1;
        console.log(`[add-attractions] No valid alternative found for "${placeName}" after 2 rounds`);
        continue;
      }

      uniquePlaces.push(selectedAlternative);
      blockedNames.add(normalizePlaceName(selectedAlternative.name));
      blockedGooglePlaceIds.add(selectedAlternative.resolved_google_place_id);
      replacedCount += 1;
      console.log(`[add-attractions] Replaced "${placeName}" -> "${selectedAlternative.name}" (reason: ${reason})`);
    }

    if (uniquePlaces.length > 0) {
      dedupedDays.push({ ...day, places: uniquePlaces });
    }
  }

  parsedContent.data = dedupedDays;
  console.log(`[add-attractions] Summary: duplicates=${duplicateCount}, wrongLocation=${wrongLocationCount}, replacements=${replacedCount}, removed=${removedCount}`);
  return parsedContent;
}

// ── Geocoding ────────────────────────────────────────────────
async function geocodePlace(placeName: string, destination: string): Promise<{ lat: number; lng: number } | null> {
  try {
    const query = encodeURIComponent(`${placeName}, ${destination}`);
    const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${query}&key=${GOOGLE_PLACES_API_KEY}`;
    const res = await fetch(url);
    const data = await res.json();
    if (data.status === "OK" && data.results?.[0]) {
      const loc = data.results[0].geometry.location;
      return { lat: loc.lat, lng: loc.lng };
    }
    return null;
  } catch { return null; }
}

// ── Proximity optimization ──────────────────────────────────
function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function optimizePlanByProximity(plan: any): Promise<any> {
  const destination = plan.title || plan.data?.[0]?.places?.[0]?.name || "";
  const allPlaces: { place: any; dayIndex: number; coords: { lat: number; lng: number } | null }[] = [];

  for (let di = 0; di < plan.data.length; di++) {
    for (const place of plan.data[di].places) {
      const entry = { place, dayIndex: di, coords: null as any };
      allPlaces.push(entry);
    }
  }

  await Promise.all(allPlaces.map(e =>
    geocodePlace(e.place.name, destination).then(c => { e.coords = c; })
  ));

  const geocoded = allPlaces.filter(p => p.coords);
  if (geocoded.length < 3) return plan;

  const numDays = plan.data.length;
  const MAX_PLACES = 5;

  // Simple nearest-neighbor sorting within each day
  for (let d = 0; d < numDays; d++) {
    const dayPlaces = allPlaces.filter(p => p.dayIndex === d && p.coords);
    if (dayPlaces.length < 2) continue;

    const ordered = [dayPlaces[0]];
    const remaining = dayPlaces.slice(1);
    while (remaining.length > 0) {
      const last = ordered[ordered.length - 1];
      let nearestIdx = 0, nearestDist = Infinity;
      for (let i = 0; i < remaining.length; i++) {
        const dist = haversineKm(last.coords!.lat, last.coords!.lng, remaining[i].coords!.lat, remaining[i].coords!.lng);
        if (dist < nearestDist) { nearestDist = dist; nearestIdx = i; }
      }
      ordered.push(remaining.splice(nearestIdx, 1)[0]);
    }

    plan.data[d].places = ordered.map(p => p.place);
  }

  return plan;
}

// ── Enrichment ──────────────────────────────────────────────
async function enrichPlacesInline(supabase: any, placeIds: string[], storageBaseUrl: string) {
  const CONCURRENCY = 3;
  for (let i = 0; i < placeIds.length; i += CONCURRENCY) {
    const batch = placeIds.slice(i, i + CONCURRENCY);
    await Promise.all(batch.map(pid => enrichSinglePlace(supabase, pid, storageBaseUrl)));
  }
}

async function enrichSinglePlace(supabase: any, placeId: string, storageBaseUrl: string) {
  try {
    const { data: place } = await supabase.from("places").select("*").eq("id", placeId).single();
    if (!place) return;
    if (place.google_place_id && place.photos?.length > 0) return;

    const searchQuery = `${place.name} ${place.address || ""}`.trim();
    const findUrl = `https://maps.googleapis.com/maps/api/place/findplacefromtext/json?input=${encodeURIComponent(searchQuery)}&inputtype=textquery&fields=place_id&key=${GOOGLE_PLACES_API_KEY}`;
    const findRes = await fetch(findUrl);
    const findData = await findRes.json();

    if (!findData.candidates?.[0]?.place_id) return;
    const googlePlaceId = findData.candidates[0].place_id;

    // Check for duplicate google_place_id
    const { data: existingWithGpid } = await supabase
      .from("places").select("id, name, photos")
      .eq("google_place_id", googlePlaceId).neq("id", placeId).maybeSingle();

    if (existingWithGpid) {
      await supabase.from("trip_plan_places").update({ place_id: existingWithGpid.id }).eq("place_id", placeId);
      await supabase.from("places").delete().eq("id", placeId);
      return;
    }

    // English-only Place Details. RU/ES are filled later by translate-plan via Lovable AI.
    // Stage 2: try persistent google_places_cache first (90-day TTL).
    const fields = "name,formatted_address,formatted_phone_number,website,rating,geometry,photos,types,editorial_summary";
    let mainDetails: any = null;
    try {
      const { getCachedPlaceDetails } = await import("../_shared/placesCache.ts");
      const cached = await getCachedPlaceDetails(googlePlaceId);
      if (cached?.data && Array.isArray(cached.data.photos) && cached.data.photos.length > 0) {
        mainDetails = cached.data;
        console.log(`[add-attractions] ✅ cache HIT for ${googlePlaceId}`);
      }
    } catch (err) {
      console.warn(`[add-attractions] cache lookup failed:`, String(err));
    }
    if (!mainDetails) {
      const url = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${googlePlaceId}&fields=${fields}&language=en&key=${GOOGLE_PLACES_API_KEY}`;
      const res = await fetch(url);
      const data = await res.json();
      if (data.status === "OK" && data.result) mainDetails = data.result;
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
    const photoRefs = (mainDetails.photos || []).slice(0, maxPhotosForTypes(mainDetails.types));
    const photoUrls = await Promise.all(
      photoRefs.map(async (photo: any, idx: number) => {
        try {
          const photoUrl = `https://maps.googleapis.com/maps/api/place/photo?maxwidth=800&photo_reference=${photo.photo_reference}&key=${GOOGLE_PLACES_API_KEY}`;
          const photoRes = await fetch(photoUrl);
          if (!photoRes.ok) return null;
          const ct = photoRes.headers.get("content-type") || "image/jpeg";
          const ext = ct.includes("png") ? "png" : "jpg";
          const blob = await photoRes.blob();
          const buffer = new Uint8Array(await blob.arrayBuffer());
          const fileName = `places/${placeId}/${idx + 1}.${ext}`;
          await supabase.storage.from("images").upload(fileName, buffer, { contentType: ct, upsert: true });
          return `${storageBaseUrl}/${fileName}`;
        } catch { return null; }
      })
    );
    const validPhotos = photoUrls.filter(Boolean);

    const updateData: any = {
      google_place_id: googlePlaceId,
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
    console.log(`[add-attractions][enrich] ✅ "${place.name}" enriched with ${validPhotos.length} photos`);
  } catch (err) {
    console.warn(`[add-attractions][enrich] Error for ${placeId}:`, getErrorMessage(err));
  }
}

// ── Replace places without photos ───────────────────────────
async function replacePlacesWithoutPhotos(supabase: any, tripPlanId: string, destination: string, language: string, storageBaseUrl: string) {
  if (!LOVABLE_API_KEY) return;

  const { data: links } = await supabase
    .from("trip_plan_places")
    .select("id, place_id, day_number, order_number, places(id, name, photos, google_place_id)")
    .eq("trip_plan_id", tripPlanId);

  if (!links) return;

  const placesWithoutPhotos = links.filter((l: any) => {
    const p = l.places;
    return p && (!p.photos || p.photos.length === 0);
  });

  if (placesWithoutPhotos.length === 0) return;

  console.log(`[add-attractions][replace] ${placesWithoutPhotos.length} places without photos`);

  const allPlaceNames = links.map((l: any) => l.places?.name).filter(Boolean);
  const langName = { ru: "Russian", en: "English", es: "Spanish" }[language] || "English";

  const placesToReplace = placesWithoutPhotos.map((l: any) => ({
    linkId: l.id, placeId: l.places.id, name: l.places.name,
    dayNumber: l.day_number, orderNumber: l.order_number,
  }));

  const prompt = `I have a travel plan "${destination}". The following places have no photos. For each, suggest a REPLACEMENT — a real, popular alternative in the same area that exists on Google Maps.

Places to replace:
${placesToReplace.map((p: any, i: number) => `${i + 1}. "${p.name}" (day ${p.dayNumber})`).join("\n")}

Existing places (do NOT suggest these):
${allPlaceNames.join(", ")}

Requirements:
- Each replacement must be a REAL place on Google Maps
- Similar type (restaurant→restaurant, landmark→landmark)
- All text in ${langName}
- Respond ONLY with JSON array:
[{"original_name":"...","replacement_name":"...","types":["tourist_attraction"],"description":"Short description"}]`;

  try {
    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          { role: "system", content: "You are a travel expert. Respond ONLY with valid JSON." },
          { role: "user", content: prompt },
        ],
      }),
    });

    if (!response.ok) return;

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content || "";
    let replacements: any[] = [];
    try {
      const jsonMatch = content.match(/\[[\s\S]*\]/);
      if (jsonMatch) replacements = JSON.parse(jsonMatch[0]);
    } catch { return; }

    if (!Array.isArray(replacements) || replacements.length === 0) return;

    for (const repl of replacements) {
      const originalEntry = placesToReplace.find((p: any) => p.name === repl.original_name);
      if (!originalEntry) continue;

      const { data: existing } = await supabase.from("places").select("id").eq("name", repl.replacement_name).maybeSingle();
      let newPlaceId: string;

      if (existing) {
        newPlaceId = existing.id;
      } else {
        let lat: number | null = null, lng: number | null = null;
        if (GOOGLE_PLACES_API_KEY) {
          const coords = await geocodePlace(repl.replacement_name, destination);
          if (coords) { lat = coords.lat; lng = coords.lng; }
        }
        const { data: newPlace, error } = await supabase.from("places").insert({
          name: repl.replacement_name, types: repl.types || [], description: repl.description || "",
          latitude: lat, longitude: lng, needs_geocoding: !lat,
        }).select().single();
        if (error || !newPlace) continue;
        newPlaceId = newPlace.id;
      }

      await supabase.from("trip_plan_places").update({ place_id: newPlaceId }).eq("id", originalEntry.linkId);

      const { data: otherLinks } = await supabase.from("trip_plan_places").select("id").eq("place_id", originalEntry.placeId).limit(1);
      if (!otherLinks || otherLinks.length === 0) {
        await supabase.from("places").delete().eq("id", originalEntry.placeId);
      }

      try { await enrichSinglePlace(supabase, newPlaceId, storageBaseUrl); } catch {}
      console.log(`[add-attractions][replace] ✅ "${repl.original_name}" -> "${repl.replacement_name}"`);
    }
  } catch (err) {
    console.error("[add-attractions][replace] Error:", err);
  }
}
