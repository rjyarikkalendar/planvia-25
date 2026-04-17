// Build the first batch of trip plan days from places already cached in the DB.
// Goal: skip the slow AI call (~25-35s) + Google geocode (~5-10s) for popular destinations.
//
// Strategy:
//   1. Fetch the locality center from geo_cities/geo_countries.
//   2. Pull all `places` rows in radius (haversine, post-filter — DB has no geo extension here).
//   3. Filter by quality (rating >= 4.0, has photos, has coordinates).
//   4. Match user-selected `activities` (culture/food/beach/nature/...) against `types`.
//   5. Split into ANCHORS (museums, landmarks — stable across seeds) and VARIATORS
//      (food, entertainment — rotated by `cacheSeed` so two plans for the same city differ).
//   6. Pack into days of 5 places each, mixing categories so each day has variety.
//   7. Sort places within each day via nearest-neighbor for walkability.
//
// Returns null when not enough places — caller falls back to AI generation.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.48.1";
import type { LocationContext } from "./locationValidator.ts";

const PLACES_PER_DAY = 5;
const MIN_DAYS_FROM_CACHE = 3;
const MAX_DAYS_FROM_CACHE = 5;
const MIN_RATING = 4.0;

// Activity → Google place types mapping
const ACTIVITY_TYPES: Record<string, string[]> = {
  culture: ["museum", "art_gallery", "tourist_attraction", "church", "synagogue", "mosque", "hindu_temple", "place_of_worship", "historical_landmark"],
  food: ["restaurant", "cafe", "bakery", "bar", "food", "meal_takeaway", "meal_delivery"],
  beach: ["beach", "natural_feature"],
  nature: ["park", "natural_feature", "campground", "zoo", "aquarium"],
  shopping: ["shopping_mall", "store", "department_store", "clothing_store"],
  nightlife: ["bar", "night_club", "casino"],
  entertainment: ["night_club", "casino", "bar", "amusement_park", "bowling_alley", "movie_theater", "stadium"],
  family: ["amusement_park", "zoo", "aquarium", "park", "tourist_attraction"],
  adventure: ["amusement_park", "stadium", "gym", "natural_feature"],
};

// "Variator" buckets — these get rotated by seed (so each plan differs).
// "Anchor" buckets stay stable (top museums = the same in every plan).
const VARIATOR_BUCKETS = new Set(["food", "nightlife", "entertainment", "shopping"]);

function categorisePlace(types: string[] | null): string[] {
  if (!types || types.length === 0) return ["culture"];
  const tl = types.map((t) => t.toLowerCase());
  const buckets = new Set<string>();
  for (const [activity, typeList] of Object.entries(ACTIVITY_TYPES)) {
    if (typeList.some((t) => tl.includes(t))) buckets.add(activity);
  }
  if (buckets.size === 0) buckets.add("culture");
  return Array.from(buckets);
}

function isVariator(buckets: string[]): boolean {
  return buckets.some((b) => VARIATOR_BUCKETS.has(b));
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

// Deterministic hash for seed-based shuffling.
// FNV-1a 32-bit — fast, well-distributed, no deps.
function seedHash(id: string, seed: number): number {
  let h = 2166136261 ^ seed;
  const s = `${seed}:${id}`;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

interface CandidatePlace {
  id: string;
  name: string;
  types: string[];
  description: string;
  latitude: number;
  longitude: number;
  rating: number;
  buckets: string[];
}

export interface CacheBatchResult {
  batchContent: {
    type: "plan";
    title: string;
    description: string;
    data: Array<{ day: number; places: Array<{ name: string; types: string[]; description: string }> }>;
  };
  usedNames: string[];
  daysProduced: number;
  candidatesFound: number;
}

async function getLocationCenter(
  supabase: ReturnType<typeof createClient>,
  ctx: LocationContext,
): Promise<{ lat: number; lng: number; radiusKm: number } | null> {
  if (ctx.type === "city" && ctx.city) {
    const { data } = await supabase
      .from("geo_cities")
      .select("latitude, longitude")
      .ilike("name", ctx.city)
      .limit(1)
      .maybeSingle();
    if (data?.latitude && data?.longitude) {
      return { lat: Number(data.latitude), lng: Number(data.longitude), radiusKm: 30 };
    }
  }
  if ((ctx.type === "country" || ctx.type === "city") && ctx.country) {
    const { data } = await supabase
      .from("geo_countries")
      .select("latitude, longitude")
      .ilike("name", ctx.country)
      .limit(1)
      .maybeSingle();
    if (data?.latitude && data?.longitude) {
      return { lat: Number(data.latitude), lng: Number(data.longitude), radiusKm: ctx.type === "country" ? 250 : 60 };
    }
  }
  return null;
}

/**
 * Build a batch of cached days. Returns null if we can't reach MIN_DAYS_FROM_CACHE.
 *
 * @param excludeNames lowercased set of place names to skip (already in plan / forbidden)
 * @param totalDaysWanted upper bound on days to produce
 * @param cacheSeed integer ≥ 0. Same seed → same plan. Different seeds rotate the variator bucket
 *                  (food/nightlife/entertainment/shopping) so two plans for the same city differ.
 */
export async function buildBatchFromCache(
  supabaseUrl: string,
  serviceRoleKey: string,
  ctx: LocationContext,
  activities: string[] = [],
  excludeNames: string[] = [],
  totalDaysWanted = MAX_DAYS_FROM_CACHE,
  cacheSeed = 0,
): Promise<CacheBatchResult | null> {
  const supabase = createClient(supabaseUrl, serviceRoleKey);
  const t0 = performance.now();

  if (ctx.type === "unknown" || (!ctx.city && !ctx.country)) {
    console.log("[dbCache] no usable location context, skipping cache lookup");
    return null;
  }

  const center = await getLocationCenter(supabase, ctx);
  if (!center) {
    console.log(`[dbCache] couldn't resolve center for ${ctx.type}=${ctx.city || ctx.country}`);
    return null;
  }
  console.log(`[dbCache] center: ${center.lat.toFixed(3)},${center.lng.toFixed(3)} radius=${center.radiusKm}km seed=${cacheSeed}`);

  const cityToken = ctx.city || "";
  const countryToken = ctx.country || "";
  const orParts: string[] = [];
  if (cityToken) orParts.push(`address.ilike.%${cityToken}%`);
  if (countryToken && ctx.type === "country") orParts.push(`address.ilike.%${countryToken}%`);
  let query = supabase
    .from("places")
    .select("id, name, types, description, latitude, longitude, rating, photos, address")
    .gte("rating", MIN_RATING)
    .not("photos", "is", null)
    .not("latitude", "is", null);
  if (orParts.length > 0) {
    query = query.or(orParts.join(","));
  }
  const { data: rows, error } = await query.limit(500);
  if (error) {
    console.warn("[dbCache] query failed:", error.message);
    return null;
  }
  if (!rows || rows.length === 0) {
    console.log("[dbCache] no candidate places in DB for this location");
    return null;
  }

  const excludeLower = new Set(excludeNames.map((n) => n.toLowerCase().trim()));
  const candidates: CandidatePlace[] = [];
  for (const r of rows as any[]) {
    const photos = Array.isArray(r.photos) ? r.photos : [];
    if (photos.length === 0) continue;
    if (excludeLower.has((r.name || "").toLowerCase().trim())) continue;
    const lat = Number(r.latitude);
    const lng = Number(r.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const dist = haversineKm(center.lat, center.lng, lat, lng);
    if (dist > center.radiusKm) continue;
    candidates.push({
      id: r.id,
      name: r.name,
      types: r.types || [],
      description: r.description || "",
      latitude: lat,
      longitude: lng,
      rating: Number(r.rating) || 0,
      buckets: categorisePlace(r.types),
    });
  }

  console.log(`[dbCache] candidates after filter: ${candidates.length} (from ${rows.length} rows)`);

  // Activity preference filter — prioritize matching ones but don't drop the rest entirely.
  const wantedBuckets = new Set(activities.map((a) => a.toLowerCase()));

  // ── Anchors vs Variators split ──────────────────────────────────────────────
  // ANCHORS: museums/landmarks/parks — sorted by rating, stable across seeds.
  // VARIATORS: food/nightlife/entertainment/shopping — sorted by seed-hash, so two plans differ.
  const anchors = candidates.filter((c) => !isVariator(c.buckets));
  const variators = candidates.filter((c) => isVariator(c.buckets));

  // Anchors: prefer wanted activities, then by rating (deterministic).
  anchors.sort((a, b) => {
    if (wantedBuckets.size > 0) {
      const aM = a.buckets.some((b1) => wantedBuckets.has(b1)) ? 1 : 0;
      const bM = b.buckets.some((b1) => wantedBuckets.has(b1)) ? 1 : 0;
      if (aM !== bM) return bM - aM;
    }
    return b.rating - a.rating;
  });

  // Variators: prefer wanted activities, then shuffle by seed-hash (rating tie-break inside hash).
  variators.sort((a, b) => {
    if (wantedBuckets.size > 0) {
      const aM = a.buckets.some((b1) => wantedBuckets.has(b1)) ? 1 : 0;
      const bM = b.buckets.some((b1) => wantedBuckets.has(b1)) ? 1 : 0;
      if (aM !== bM) return bM - aM;
    }
    return seedHash(a.id, cacheSeed) - seedHash(b.id, cacheSeed);
  });

  // Mix: target ~60% anchors, ~40% variators per day. With PLACES_PER_DAY=5 → 3 anchors + 2 variators.
  const ANCHORS_PER_DAY = 3;
  const VARIATORS_PER_DAY = PLACES_PER_DAY - ANCHORS_PER_DAY;

  const maxDaysByAnchors = Math.floor(anchors.length / ANCHORS_PER_DAY);
  const maxDaysByVariators = variators.length > 0
    ? Math.floor(variators.length / Math.max(VARIATORS_PER_DAY, 1))
    : 0;
  // If we have no variators, we can still build a plan from anchors only (degraded mode).
  const maxDaysPossible = variators.length === 0
    ? Math.floor(anchors.length / PLACES_PER_DAY)
    : Math.min(maxDaysByAnchors, maxDaysByVariators);

  const targetDays = Math.min(totalDaysWanted, MAX_DAYS_FROM_CACHE, maxDaysPossible);
  if (targetDays < MIN_DAYS_FROM_CACHE) {
    console.log(`[dbCache] not enough places for ${MIN_DAYS_FROM_CACHE} days (anchors=${anchors.length}, variators=${variators.length})`);
    return null;
  }

  // Build the selected pool: take needed anchors + needed variators.
  const selected: CandidatePlace[] = variators.length === 0
    ? anchors.slice(0, targetDays * PLACES_PER_DAY)
    : [
      ...anchors.slice(0, targetDays * ANCHORS_PER_DAY),
      ...variators.slice(0, targetDays * VARIATORS_PER_DAY),
    ];

  console.log(`[dbCache] selected: ${selected.length} (anchors taken=${Math.min(anchors.length, targetDays * ANCHORS_PER_DAY)}, variators taken=${Math.min(variators.length, targetDays * VARIATORS_PER_DAY)})`);

  // ── Geographic clustering into days (k-means-lite) ──────────────────────────
  const seeds: CandidatePlace[] = [selected[0]];
  while (seeds.length < targetDays) {
    let best: CandidatePlace | null = null;
    let bestMinDist = -1;
    for (const c of selected) {
      if (seeds.includes(c)) continue;
      const minDist = Math.min(...seeds.map((s) => haversineKm(s.latitude, s.longitude, c.latitude, c.longitude)));
      if (minDist > bestMinDist) {
        bestMinDist = minDist;
        best = c;
      }
    }
    if (!best) break;
    seeds.push(best);
  }

  const dayBuckets: CandidatePlace[][] = seeds.map((s) => [s]);
  const remaining = selected.filter((c) => !seeds.includes(c));
  remaining.sort((a, b) => {
    const da = Math.min(...seeds.map((s) => haversineKm(s.latitude, s.longitude, a.latitude, a.longitude)));
    const db = Math.min(...seeds.map((s) => haversineKm(s.latitude, s.longitude, b.latitude, b.longitude)));
    return da - db;
  });
  for (const c of remaining) {
    const ranked = seeds
      .map((s, i) => ({ i, dist: haversineKm(s.latitude, s.longitude, c.latitude, c.longitude) }))
      .sort((a, b) => a.dist - b.dist);
    for (const { i } of ranked) {
      if (dayBuckets[i].length < PLACES_PER_DAY) {
        dayBuckets[i].push(c);
        break;
      }
    }
  }

  // Nearest-neighbor sort within each day.
  for (let i = 0; i < dayBuckets.length; i++) {
    const bucket = dayBuckets[i];
    if (bucket.length < 2) continue;
    const ordered: CandidatePlace[] = [bucket[0]];
    const rest = bucket.slice(1);
    while (rest.length > 0) {
      const last = ordered[ordered.length - 1];
      let nearestIdx = 0;
      let nearestDist = Infinity;
      for (let j = 0; j < rest.length; j++) {
        const d = haversineKm(last.latitude, last.longitude, rest[j].latitude, rest[j].longitude);
        if (d < nearestDist) {
          nearestDist = d;
          nearestIdx = j;
        }
      }
      ordered.push(rest.splice(nearestIdx, 1)[0]);
    }
    dayBuckets[i] = ordered;
  }

  const data = dayBuckets.map((bucket, idx) => ({
    day: idx + 1,
    places: bucket.map((p) => ({ name: p.name, types: p.types, description: p.description })),
  }));
  const usedNames = selected.map((p) => p.name);

  const locName = ctx.city || ctx.country || "your destination";
  const dt = Math.round(performance.now() - t0);
  console.log(`[dbCache] ✓ built ${targetDays} days from cache in ${dt}ms (${selected.length} places, seed=${cacheSeed})`);

  return {
    batchContent: {
      type: "plan",
      title: `Trip to ${locName}`,
      description: `Curated highlights of ${locName}`,
      data,
    },
    usedNames,
    daysProduced: targetDays,
    candidatesFound: candidates.length,
  };
}
