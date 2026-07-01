import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.48.1";
import { hasSerpApi, serpGeocode } from "../_shared/serpApi.ts";

const GOOGLE_PLACES_API_KEY = (Deno.env.get("GOOGLE_API_KEY") ?? Deno.env.get("GOOGLE_PLACES_API_KEY"));
const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const LANGUAGES = ["en", "ru", "es"];
const BATCH_SIZE = 20;

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  if (!GOOGLE_PLACES_API_KEY || !SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    return new Response(JSON.stringify({ error: "Missing configuration" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  try {
    // Fetch places that need geocoding
    const { data: places, error } = await supabase
      .from("places")
      .select("id, name, multilingual")
      .eq("needs_geocoding", true)
      .is("latitude", null)
      .limit(BATCH_SIZE);

    if (error) throw error;
    if (!places || places.length === 0) {
      return new Response(JSON.stringify({ success: true, message: "No places to geocode", processed: 0 }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    console.log(`Found ${places.length} places needing geocoding`);

    let successCount = 0;
    let failCount = 0;

    for (const place of places) {
      // Build list of name variants to try: original name + multilingual names
      const namesToTry: string[] = [place.name];
      if (place.multilingual && typeof place.multilingual === "object") {
        for (const lang of LANGUAGES) {
          const ml = (place.multilingual as Record<string, any>)[lang];
          if (ml?.name && !namesToTry.includes(ml.name)) {
            namesToTry.push(ml.name);
          }
        }
      }

      let found = false;
      for (const name of namesToTry) {
        const coords = await geocodePlace(name);
        if (coords) {
          const { error: updateError } = await supabase
            .from("places")
            .update({
              latitude: coords.lat,
              longitude: coords.lng,
              needs_geocoding: false,
            })
            .eq("id", place.id);

          if (updateError) {
            console.error(`Failed to update place ${place.id}: ${updateError.message}`);
          } else {
            console.log(`✅ Geocoded "${place.name}" using variant "${name}": ${coords.lat}, ${coords.lng}`);
            successCount++;
            found = true;
          }
          break;
        }
      }

      if (!found) {
        console.warn(`❌ Could not geocode "${place.name}" with any name variant`);
        failCount++;
      }
    }

    return new Response(JSON.stringify({
      success: true,
      processed: places.length,
      geocoded: successCount,
      failed: failCount,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("retry-geocode error:", err.message);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

async function geocodePlace(placeName: string): Promise<{ lat: number; lng: number } | null> {
  // Try SerpAPI first (cheaper); fall back to Google Geocoding
  if (hasSerpApi()) {
    try {
      const c = await serpGeocode(placeName);
      if (c) {
        console.log(`[geocode] SerpAPI hit "${placeName}" ${c.lat},${c.lng}`);
        return c;
      }
    } catch (e) {
      console.warn(`[geocode] SerpAPI failed for "${placeName}":`, String(e));
    }
  }
  try {
    const query = encodeURIComponent(placeName);
    const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${query}&key=${GOOGLE_PLACES_API_KEY}`;
    const res = await fetch(url);
    const data = await res.json();
    console.log(`[geocode] google "${placeName}" status=${data.status} err=${data.error_message || ''}`);
    if (data.status === "OK" && data.results?.[0]) {
      const loc = data.results[0].geometry.location;
      return { lat: loc.lat, lng: loc.lng };
    }
    return null;
  } catch (e) {
    console.error(`[geocode] fetch failed for "${placeName}":`, String(e));
    return null;
  }
}
