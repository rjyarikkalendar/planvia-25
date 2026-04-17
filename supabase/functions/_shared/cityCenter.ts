// Resolve a LocationContext to a (lat, lng) center using `geo_cities` / `geo_countries`.
// Cached in-process per worker. Used for:
//   - Google Places `locationbias=circle:Rkm@lat,lng` to prefer nearby results
//   - Coordinate-based validation (haversine distance from city center)

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.48.1";
import type { LocationContext } from "./locationValidator.ts";

const cache = new Map<string, { lat: number; lng: number; radiusKm: number } | null>();

export interface CityCenter {
  lat: number;
  lng: number;
  /** Default radius for the resolved entity (city=30, region=100, country=500). */
  radiusKm: number;
}

export async function resolveCityCenter(
  supabaseUrl: string,
  serviceRoleKey: string,
  ctx: LocationContext,
): Promise<CityCenter | null> {
  if (!ctx || ctx.type === "unknown") return null;
  const key = JSON.stringify({
    t: ctx.type, c: ctx.city || "", r: ctx.region || "", co: ctx.country || "", cn: ctx.continent || "",
  });
  if (cache.has(key)) return cache.get(key) ?? null;

  const supabase = createClient(supabaseUrl, serviceRoleKey);
  let result: CityCenter | null = null;

  try {
    if (ctx.type === "city" && ctx.city) {
      let q = supabase.from("geo_cities").select("latitude, longitude, country_code").ilike("name", ctx.city).limit(5);
      const { data } = await q;
      const row = (data || []).find((r: any) => r.latitude != null && r.longitude != null);
      if (row) result = { lat: Number(row.latitude), lng: Number(row.longitude), radiusKm: 30 };
    } else if (ctx.type === "region" && ctx.region) {
      const { data } = await supabase.from("geo_regions").select("latitude, longitude").ilike("name", ctx.region).limit(1);
      const row = (data || [])[0];
      if (row?.latitude != null && row?.longitude != null) {
        result = { lat: Number(row.latitude), lng: Number(row.longitude), radiusKm: 100 };
      }
    } else if (ctx.type === "country" && ctx.country) {
      const { data } = await supabase.from("geo_countries").select("latitude, longitude").ilike("name", ctx.country).limit(1);
      const row = (data || [])[0];
      if (row?.latitude != null && row?.longitude != null) {
        result = { lat: Number(row.latitude), lng: Number(row.longitude), radiusKm: 500 };
      }
    }
  } catch (e) {
    console.warn("[cityCenter] lookup failed:", String(e));
  }

  cache.set(key, result);
  return result;
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Build the `locationbias` query-string fragment for Google Places Find Place / Text Search.
 * Returns "" if center is null. Caller should append as `&${fragment}` if non-empty.
 */
export function buildLocationBias(center: CityCenter | null, overrideRadiusKm?: number): string {
  if (!center) return "";
  const radiusKm = overrideRadiusKm ?? center.radiusKm;
  const radiusM = Math.round(radiusKm * 1000);
  return `locationbias=circle%3A${radiusM}%40${center.lat}%2C${center.lng}`;
}
