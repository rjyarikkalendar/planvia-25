import "./placesNewShim.ts";
// Persistent cache wrapper around Google Place Details.
// Reads from public.google_places_cache (90-day TTL); on miss fetches from
// Google and writes back. All edge functions that need place details should
// use `getCachedPlaceDetails(placeId)` instead of calling Google directly.
//
// Designed to be safe to call from any edge function context: uses the
// service-role key to bypass RLS for writes.

import { createClient, SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const GOOGLE_PLACES_API_KEY = (Deno.env.get("GOOGLE_API_KEY") ?? Deno.env.get("GOOGLE_PLACES_API_KEY")) || "";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";

// Default fields we always fetch — keep in sync with locationValidator + planner needs.
const DEFAULT_FIELDS = [
  "place_id", "name", "formatted_address", "address_components",
  "geometry", "rating", "user_ratings_total", "types", "photos",
  "website", "international_phone_number", "url",
  "editorial_summary", "opening_hours", "price_level",
].join(",");

let _client: SupabaseClient | null = null;
function client(): SupabaseClient {
  if (!_client) _client = createClient(SUPABASE_URL, SERVICE_ROLE);
  return _client;
}

export interface CachedPlaceDetails {
  google_place_id: string;
  data: any;
  name: string | null;
  formatted_address: string | null;
  country_code: string | null;
  latitude: number | null;
  longitude: number | null;
  fetched_at: string;
  expires_at: string;
  fromCache: boolean;
}

interface RawDetails {
  data: any;
  name: string | null;
  formatted_address: string | null;
  country_code: string | null;
  latitude: number | null;
  longitude: number | null;
}

function extractDerived(result: any): RawDetails {
  const components: Array<{ long_name: string; short_name: string; types: string[] }> =
    result?.address_components || [];
  const countryComp = components.find((c) => c.types?.includes("country"));
  const loc = result?.geometry?.location;
  return {
    data: result,
    name: result?.name ?? null,
    formatted_address: result?.formatted_address ?? null,
    country_code: countryComp?.short_name?.toUpperCase() ?? null,
    latitude: typeof loc?.lat === "number" ? loc.lat : null,
    longitude: typeof loc?.lng === "number" ? loc.lng : null,
  };
}

/**
 * Fetch Google Place Details using cache-aside strategy.
 * - Returns cached entry if not expired.
 * - On miss/expired: fetches from Google, upserts into cache, returns fresh entry.
 * - Returns `null` if Google has no data or both cache and Google fail.
 */
export async function getCachedPlaceDetails(
  googlePlaceId: string,
  opts?: { force?: boolean; language?: string; fields?: string },
): Promise<CachedPlaceDetails | null> {
  if (!googlePlaceId) return null;
  const supabase = client();

  // 1) Cache lookup (skip if force)
  if (!opts?.force) {
    const { data: row } = await supabase
      .from("google_places_cache")
      .select("*")
      .eq("google_place_id", googlePlaceId)
      .maybeSingle();

    if (row && new Date(row.expires_at).getTime() > Date.now()) {
      // fire-and-forget hit-count bump
      supabase
        .from("google_places_cache")
        .update({ hit_count: (row.hit_count || 0) + 1, last_hit_at: new Date().toISOString() })
        .eq("google_place_id", googlePlaceId)
        .then(() => {}, () => {});
      return { ...row, fromCache: true } as CachedPlaceDetails;
    }
  }

  // 2) Miss / expired → fetch from Google
  if (!GOOGLE_PLACES_API_KEY) return null;
  const lang = opts?.language || "en";
  const fields = opts?.fields || DEFAULT_FIELDS;
  const url = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${googlePlaceId}&language=${lang}&fields=${fields}&key=${GOOGLE_PLACES_API_KEY}`;
  let result: any = null;
  try {
    const res = await fetch(url);
    const json = await res.json();
    if (json.status === "OK" && json.result) result = json.result;
  } catch (err) {
    console.warn(`[placesCache] Google fetch failed for ${googlePlaceId}:`, String(err));
    return null;
  }
  if (!result) return null;

  const derived = extractDerived(result);

  // 3) Upsert into cache (135-day TTL).
  // Photos are intentionally stripped — we serve them from our own Storage,
  // so caching the volatile photo_reference array is wasteful.
  const expiresAt = new Date(Date.now() + 135 * 24 * 60 * 60 * 1000).toISOString();
  const fetchedAt = new Date().toISOString();
  const dataNoPhotos = { ...derived.data };
  delete dataNoPhotos.photos;
  const row = {
    google_place_id: googlePlaceId,
    data: dataNoPhotos,
    name: derived.name,
    formatted_address: derived.formatted_address,
    country_code: derived.country_code,
    latitude: derived.latitude,
    longitude: derived.longitude,
    fetched_at: fetchedAt,
    expires_at: expiresAt,
    source: "place_details",
    last_hit_at: fetchedAt,
    hit_count: 1,
  };

  const { error } = await supabase
    .from("google_places_cache")
    .upsert(row, { onConflict: "google_place_id" });
  if (error) {
    console.warn(`[placesCache] upsert failed for ${googlePlaceId}:`, error.message);
  }

  return { ...row, fromCache: false };
}

/** Convenience: just get coords (lat/lng) from cache or Google. */
export async function getCachedCoords(googlePlaceId: string): Promise<{ lat: number; lng: number } | null> {
  const c = await getCachedPlaceDetails(googlePlaceId);
  if (c?.latitude != null && c?.longitude != null) {
    return { lat: Number(c.latitude), lng: Number(c.longitude) };
  }
  return null;
}
