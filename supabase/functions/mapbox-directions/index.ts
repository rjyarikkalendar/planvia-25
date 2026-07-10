// Cached Mapbox Directions proxy.
// Reads from public.mapbox_directions_cache (180-day TTL); on miss fetches
// from Mapbox and stores the geometry + distance/duration. Reduces Mapbox
// Directions quota consumption drastically when the same trip is rendered
// repeatedly.

import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

const MAPBOX_TOKEN = Deno.env.get("MAPBOX_TOKEN") || "";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

interface Point {
  lat: number;
  lng: number;
}

interface Segment {
  from: Point;
  to: Point;
}

interface SegmentResult {
  coordinates: [number, number][];
  distance_meters: number;
  duration_seconds: number;
  cached: boolean;
}

function round(v: number): number {
  return Math.round(v * 100000) / 100000; // ~1.1m precision
}

function keyFor(profile: string, a: Point, b: Point): string {
  return `${profile}:${round(a.lat)},${round(a.lng)}->${round(b.lat)},${round(b.lng)}`;
}

function isValidPoint(p: any): p is Point {
  return p && typeof p.lat === "number" && typeof p.lng === "number"
    && p.lat >= -90 && p.lat <= 90 && p.lng >= -180 && p.lng <= 180;
}

async function fetchFromMapbox(profile: string, a: Point, b: Point): Promise<SegmentResult | null> {
  if (!MAPBOX_TOKEN) return null;
  const coords = `${a.lng},${a.lat};${b.lng},${b.lat}`;
  const url = `https://api.mapbox.com/directions/v5/mapbox/${profile}/${coords}?geometries=geojson&overview=full&access_token=${MAPBOX_TOKEN}`;
  try {
    const res = await fetch(url);
    if (!res.ok) {
      console.warn(`[mapbox-directions] Mapbox ${res.status}`);
      return null;
    }
    const json = await res.json();
    const route = json.routes?.[0];
    if (!route) return null;
    return {
      coordinates: route.geometry.coordinates as [number, number][],
      distance_meters: route.distance,
      duration_seconds: route.duration,
      cached: false,
    };
  } catch (err) {
    console.warn(`[mapbox-directions] fetch failed:`, String(err));
    return null;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const profile: string = ["walking", "driving", "cycling"].includes(body?.profile)
      ? body.profile
      : "walking";
    const segments: Segment[] = Array.isArray(body?.segments) ? body.segments : [];

    if (!segments.length || segments.length > 100) {
      return new Response(
        JSON.stringify({ error: "segments must be a non-empty array of at most 100 items" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }
    for (const s of segments) {
      if (!isValidPoint(s?.from) || !isValidPoint(s?.to)) {
        return new Response(
          JSON.stringify({ error: "each segment needs from{lat,lng} and to{lat,lng}" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
    }

    const supabase = createClient(SUPABASE_URL, SERVICE_ROLE);
    const keys = segments.map((s) => keyFor(profile, s.from, s.to));

    // 1) Bulk cache lookup.
    const { data: cachedRows } = await supabase
      .from("mapbox_directions_cache")
      .select("cache_key, distance_meters, duration_seconds, geometry, expires_at")
      .in("cache_key", keys);

    const now = Date.now();
    const cacheByKey = new Map<string, any>();
    for (const row of cachedRows || []) {
      if (new Date(row.expires_at).getTime() > now) {
        cacheByKey.set(row.cache_key, row);
      }
    }

    // 2) Fill misses from Mapbox and collect upserts.
    const results: (SegmentResult | null)[] = [];
    const hitKeys: string[] = [];
    const toInsert: any[] = [];

    for (let i = 0; i < segments.length; i++) {
      const key = keys[i];
      const cached = cacheByKey.get(key);
      if (cached) {
        results.push({
          coordinates: cached.geometry?.coordinates || [],
          distance_meters: Number(cached.distance_meters),
          duration_seconds: Number(cached.duration_seconds),
          cached: true,
        });
        hitKeys.push(key);
        continue;
      }
      const seg = segments[i];
      const fetched = await fetchFromMapbox(profile, seg.from, seg.to);
      results.push(fetched);
      if (fetched) {
        toInsert.push({
          cache_key: key,
          profile,
          from_lat: seg.from.lat,
          from_lng: seg.from.lng,
          to_lat: seg.to.lat,
          to_lng: seg.to.lng,
          distance_meters: fetched.distance_meters,
          duration_seconds: fetched.duration_seconds,
          geometry: { type: "LineString", coordinates: fetched.coordinates },
          fetched_at: new Date().toISOString(),
          last_hit_at: new Date().toISOString(),
          expires_at: new Date(now + 180 * 24 * 60 * 60 * 1000).toISOString(),
          hit_count: 1,
        });
      }
    }

    // 3) Persist new rows.
    if (toInsert.length) {
      const { error } = await supabase
        .from("mapbox_directions_cache")
        .upsert(toInsert, { onConflict: "cache_key" });
      if (error) console.warn("[mapbox-directions] upsert failed:", error.message);
    }

    // 4) Bump last_hit_at for cache hits (fire-and-forget).
    if (hitKeys.length) {
      supabase
        .from("mapbox_directions_cache")
        .update({ last_hit_at: new Date().toISOString() })
        .in("cache_key", hitKeys)
        .then(() => {}, () => {});
    }

    const hits = results.filter((r) => r?.cached).length;
    const misses = results.filter((r) => r && !r.cached).length;
    const failed = results.filter((r) => !r).length;

    return new Response(
      JSON.stringify({
        profile,
        segments: results,
        stats: { total: results.length, hits, misses, failed },
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    console.error("[mapbox-directions] error:", err);
    return new Response(
      JSON.stringify({ error: String(err) }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
