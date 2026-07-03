// SerpAPI wrapper for Google Maps / Places / Geocoding.
// Docs: https://serpapi.com/google-maps-api
//
// Why: replaces most Google Places API calls with SerpAPI's parsed results.
// Notes:
//  - SerpAPI does NOT expose Google's `photo_reference`. Instead each place has
//    direct `thumbnail`/`image` URLs. We download these to Storage as before,
//    so `photo_reference` is no longer needed downstream.
//  - Only Places Search / Details / Geocoding are covered here.
//    Directions API and Maps Static/JS API stay on Google directly.

const SERPAPI_KEY = Deno.env.get("SERPAPI_KEY");
const SERPAPI_BASE = "https://serpapi.com/search.json";

export const hasSerpApi = () => !!SERPAPI_KEY;

// Per-invocation call counter. Reset with resetSerpApiCounters().
// Buckets keyed by SerpAPI `engine` param, plus a total.
const _counters: Record<string, number> = {};
export function resetSerpApiCounters() {
  for (const k of Object.keys(_counters)) delete _counters[k];
}
export function getSerpApiCounters(): Record<string, number> {
  return { ...(_counters) };
}

async function serpFetch(params: Record<string, string>): Promise<any> {
  if (!SERPAPI_KEY) throw new Error("SERPAPI_KEY not configured");
  const engine = params.engine || "unknown";
  _counters[engine] = (_counters[engine] || 0) + 1;
  _counters.total = (_counters.total || 0) + 1;
  const usp = new URLSearchParams({ ...params, api_key: SERPAPI_KEY });
  const url = `${SERPAPI_BASE}?${usp.toString()}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`SerpAPI HTTP ${res.status}: ${await res.text().catch(() => "")}`);
  }
  const data = await res.json();
  if (data.error) {
    throw new Error(`SerpAPI error: ${data.error}`);
  }
  return data;
}

// Search Google Maps for a place, return Google's place_id + a normalized result
export interface SerpPlace {
  place_id: string;             // Google place_id (ChIJ...)
  data_id?: string;             // SerpAPI data_id (needed for photos endpoint)
  name: string;
  address?: string;
  latitude?: number;
  longitude?: number;
  rating?: number;
  phone?: string;
  website?: string;
  types?: string[];
  description?: string;
  thumbnail?: string;           // direct image URL
  images?: string[];            // additional gallery images if present
}

function normalizeLocalResult(r: any): SerpPlace | null {
  const place_id = r?.place_id || r?.place_id_search;
  if (!place_id) return null;
  return {
    place_id,
    data_id: r?.data_id,
    name: r?.title || "",
    address: r?.address,
    latitude: r?.gps_coordinates?.latitude,
    longitude: r?.gps_coordinates?.longitude,
    rating: typeof r?.rating === "number" ? r.rating : undefined,
    phone: r?.phone,
    website: r?.website,
    types: Array.isArray(r?.types) ? r.types : (r?.type ? [r.type] : undefined),
    description: r?.description,
    thumbnail: r?.thumbnail,
    images: undefined,
  };
}

// Text search — returns the first matching place or null.
export async function serpSearchPlace(query: string, opts?: {
  lat?: number; lng?: number; language?: string;
}): Promise<SerpPlace | null> {
  const params: Record<string, string> = {
    engine: "google_maps",
    q: query,
    type: "search",
    hl: opts?.language || "en",
  };
  if (opts?.lat != null && opts?.lng != null) {
    // SerpAPI expects "@lat,lng,zoom" for `ll`
    params.ll = `@${opts.lat},${opts.lng},14z`;
  }
  const data = await serpFetch(params);
  // Prefer `place_results` (exact match), else first `local_results`
  if (data.place_results) {
    return normalizeLocalResult(data.place_results);
  }
  const first = Array.isArray(data.local_results) ? data.local_results[0] : null;
  return first ? normalizeLocalResult(first) : null;
}

// Full details by Google place_id
export async function serpPlaceDetails(placeId: string, language = "en"): Promise<SerpPlace | null> {
  const data = await serpFetch({
    engine: "google_maps",
    place_id: placeId,
    hl: language,
  });
  const p = data.place_results;
  if (!p) return null;
  return normalizeLocalResult(p);
}

// Photos gallery for a place via SerpAPI Google Maps Photos engine
export async function serpPlacePhotos(dataId: string, limit = 5): Promise<string[]> {
  try {
    const data = await serpFetch({
      engine: "google_maps_photos",
      data_id: dataId,
    });
    const photos: any[] = data?.photos || [];
    return photos
      .map((p) => p?.image || p?.thumbnail)
      .filter((u): u is string => !!u)
      .slice(0, limit);
  } catch (e) {
    console.warn(`[serpApi] photos fetch failed for ${dataId}:`, String(e));
    return [];
  }
}

// Geocoding — approximate via google_maps search: first result's coordinates
export async function serpGeocode(query: string): Promise<{ lat: number; lng: number } | null> {
  try {
    const data = await serpFetch({
      engine: "google_maps",
      q: query,
      type: "search",
      hl: "en",
    });
    const coords = data?.place_results?.gps_coordinates
      || data?.local_results?.[0]?.gps_coordinates
      || data?.search_information?.local_results?.[0]?.gps_coordinates;
    if (coords?.latitude != null && coords?.longitude != null) {
      return { lat: coords.latitude, lng: coords.longitude };
    }
    return null;
  } catch (e) {
    console.warn(`[serpApi] geocode failed for "${query}":`, String(e));
    return null;
  }
}
