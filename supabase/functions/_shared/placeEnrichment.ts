// Shared SerpAPI-first helpers for place enrichment.
// Each function tries SerpAPI first, falls back to Google Places on failure.
// Kept small & side-effect-free (no DB/storage writes).

import {
  hasSerpApi,
  serpSearchPlace,
  serpPlaceDetails,
  serpPlacePhotos,
} from "./serpApi.ts";

const GOOGLE_KEY = Deno.env.get("GOOGLE_API_KEY") ?? Deno.env.get("GOOGLE_PLACES_API_KEY");

export interface FindOpts {
  lat?: number | null;
  lng?: number | null;
  locationBiasQuery?: string; // pre-built Google `locationbias=...` string, no leading &
}

export interface FindResult {
  place_id: string;
  data_id?: string;      // present only for SerpAPI results
  thumbnail?: string;    // convenience: single fallback image
}

/**
 * Resolve a search query into a Google place_id.
 * SerpAPI first (returns data_id useful for photos), Google Places findplacefromtext fallback.
 */
export async function resolvePlaceId(query: string, opts: FindOpts = {}): Promise<FindResult | null> {
  if (!query) return null;

  if (hasSerpApi()) {
    try {
      const p = await serpSearchPlace(query, {
        lat: opts.lat ?? undefined,
        lng: opts.lng ?? undefined,
      });
      if (p?.place_id) {
        return { place_id: p.place_id, data_id: p.data_id, thumbnail: p.thumbnail };
      }
    } catch (e) {
      console.warn(`[placeEnrichment] SerpAPI search failed for "${query}":`, String(e));
    }
  }

  if (!GOOGLE_KEY) return null;
  try {
    const bias = opts.locationBiasQuery ? `&${opts.locationBiasQuery}` : "";
    const url = `https://maps.googleapis.com/maps/api/place/findplacefromtext/json?input=${encodeURIComponent(query)}&inputtype=textquery&fields=place_id${bias}&key=${GOOGLE_KEY}`;
    const r = await fetch(url);
    const d = await r.json();
    const pid = d.candidates?.[0]?.place_id;
    return pid ? { place_id: pid } : null;
  } catch (e) {
    console.warn(`[placeEnrichment] Google findplacefromtext failed for "${query}":`, String(e));
    return null;
  }
}

/**
 * Fetch place details in a Google-shaped object:
 *   { name, formatted_address, formatted_phone_number, website, rating, geometry, photos, types, editorial_summary }
 * `photos` may be omitted (SerpAPI path) — callers should also consult `resolvePhotoUrls`.
 */
export async function resolvePlaceDetails(placeId: string, language = "en"): Promise<any | null> {
  if (!placeId) return null;

  if (hasSerpApi()) {
    try {
      const p = await serpPlaceDetails(placeId, language);
      if (p) {
        return {
          name: p.name,
          formatted_address: p.address,
          formatted_phone_number: p.phone,
          website: p.website,
          rating: p.rating,
          types: p.types,
          geometry: p.latitude != null && p.longitude != null
            ? { location: { lat: p.latitude, lng: p.longitude } }
            : undefined,
          editorial_summary: p.description ? { overview: p.description } : undefined,
          // NOTE: no `photos` here — SerpAPI doesn't expose Google photo_reference.
        };
      }
    } catch (e) {
      console.warn(`[placeEnrichment] SerpAPI details failed for ${placeId}:`, String(e));
    }
  }

  if (!GOOGLE_KEY) return null;
  try {
    const fields = "name,formatted_address,address_components,formatted_phone_number,website,rating,geometry,photos,types,editorial_summary";
    const url = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${placeId}&fields=${fields}&language=${language}&key=${GOOGLE_KEY}`;
    const r = await fetch(url);
    const d = await r.json();
    return d.status === "OK" ? d.result : null;
  } catch (e) {
    console.warn(`[placeEnrichment] Google details failed for ${placeId}:`, String(e));
    return null;
  }
}

/**
 * Resolve final image URLs to download.
 * Prefers SerpAPI photo gallery (direct URLs). Falls back to Google `place/photo` URLs
 * built from `photo_reference` present in `googleDetails.photos`.
 * Returned URLs are ready-to-fetch (no further auth needed for SerpAPI thumbnails;
 * Google photo URLs are pre-signed with the key).
 */
export async function resolvePhotoUrls(opts: {
  dataId?: string | null;
  thumbnail?: string | null;
  googlePhotos?: Array<{ photo_reference?: string }> | null;
  limit: number;
}): Promise<string[]> {
  const { dataId, thumbnail, googlePhotos, limit } = opts;
  if (limit <= 0) return [];

  if (hasSerpApi() && dataId) {
    try {
      const urls = await serpPlacePhotos(dataId, limit);
      if (urls.length > 0) return urls.slice(0, limit);
    } catch (e) {
      console.warn(`[placeEnrichment] SerpAPI photos failed for ${dataId}:`, String(e));
    }
  }

  if (Array.isArray(googlePhotos) && googlePhotos.length > 0 && GOOGLE_KEY) {
    return googlePhotos.slice(0, limit)
      .map((p) => p?.photo_reference
        ? `https://maps.googleapis.com/maps/api/place/photo?maxwidth=800&photo_reference=${p.photo_reference}&key=${GOOGLE_KEY}`
        : null)
      .filter((u): u is string => !!u);
  }

  if (thumbnail) return [thumbnail];
  return [];
}

/**
 * Geocode a free-form address. SerpAPI first, Google Geocoding fallback.
 */
export async function resolveGeocode(query: string): Promise<{ lat: number; lng: number } | null> {
  if (!query) return null;

  if (hasSerpApi()) {
    try {
      const { serpGeocode } = await import("./serpApi.ts");
      const r = await serpGeocode(query);
      if (r) return r;
    } catch (e) {
      console.warn(`[placeEnrichment] SerpAPI geocode failed for "${query}":`, String(e));
    }
  }

  if (!GOOGLE_KEY) return null;
  try {
    const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(query)}&key=${GOOGLE_KEY}`;
    const r = await fetch(url);
    const d = await r.json();
    if (d.status === "OK" && d.results?.[0]) {
      const loc = d.results[0].geometry.location;
      return { lat: loc.lat, lng: loc.lng };
    }
    return null;
  } catch (e) {
    console.warn(`[placeEnrichment] Google geocode failed for "${query}":`, String(e));
    return null;
  }
}
