import "./placesNewShim.ts";
// Shared location validation utilities for AI-generated places.
// Used by ai-trip-planner, add-attractions, add-places-to-day.
//
// Strategy:
// - Resolve a Google place_id → fetch address_components
// - Match expected location (continent | country | region | city) against components
// - Fail-open on transient errors (return true) to avoid false negatives

const GOOGLE_PLACES_API_KEY = (Deno.env.get("GOOGLE_API_KEY") ?? Deno.env.get("GOOGLE_PLACES_API_KEY"));

export type LocationType = "continent" | "country" | "region" | "city" | "unknown";

export interface LocationContext {
  type: LocationType;
  city?: string;
  region?: string;   // state/province/oblast
  country?: string;
  continent?: string;
}

// ISO 3166-1 alpha-2 country code → continent code matching geo_continents.code
// Source: standard UN M49 mapping (compact subset; missing countries default to "unknown")
const COUNTRY_TO_CONTINENT: Record<string, string> = {
  // Europe
  AD:"EU",AL:"EU",AT:"EU",BA:"EU",BE:"EU",BG:"EU",BY:"EU",CH:"EU",CY:"EU",CZ:"EU",
  DE:"EU",DK:"EU",EE:"EU",ES:"EU",FI:"EU",FO:"EU",FR:"EU",GB:"EU",GE:"EU",GG:"EU",
  GI:"EU",GR:"EU",HR:"EU",HU:"EU",IE:"EU",IM:"EU",IS:"EU",IT:"EU",JE:"EU",LI:"EU",
  LT:"EU",LU:"EU",LV:"EU",MC:"EU",MD:"EU",ME:"EU",MK:"EU",MT:"EU",NL:"EU",NO:"EU",
  PL:"EU",PT:"EU",RO:"EU",RS:"EU",RU:"EU",SE:"EU",SI:"EU",SK:"EU",SM:"EU",UA:"EU",
  VA:"EU",XK:"EU",
  // Asia
  AE:"AS",AF:"AS",AM:"AS",AZ:"AS",BD:"AS",BH:"AS",BN:"AS",BT:"AS",CN:"AS",HK:"AS",
  ID:"AS",IL:"AS",IN:"AS",IQ:"AS",IR:"AS",JO:"AS",JP:"AS",KG:"AS",KH:"AS",KP:"AS",
  KR:"AS",KW:"AS",KZ:"AS",LA:"AS",LB:"AS",LK:"AS",MM:"AS",MN:"AS",MO:"AS",MV:"AS",
  MY:"AS",NP:"AS",OM:"AS",PH:"AS",PK:"AS",PS:"AS",QA:"AS",SA:"AS",SG:"AS",SY:"AS",
  TH:"AS",TJ:"AS",TL:"AS",TM:"AS",TR:"AS",TW:"AS",UZ:"AS",VN:"AS",YE:"AS",
  // Africa
  AO:"AF",BF:"AF",BI:"AF",BJ:"AF",BW:"AF",CD:"AF",CF:"AF",CG:"AF",CI:"AF",CM:"AF",
  CV:"AF",DJ:"AF",DZ:"AF",EG:"AF",EH:"AF",ER:"AF",ET:"AF",GA:"AF",GH:"AF",GM:"AF",
  GN:"AF",GQ:"AF",GW:"AF",KE:"AF",KM:"AF",LR:"AF",LS:"AF",LY:"AF",MA:"AF",MG:"AF",
  ML:"AF",MR:"AF",MU:"AF",MW:"AF",MZ:"AF",NA:"AF",NE:"AF",NG:"AF",RE:"AF",RW:"AF",
  SC:"AF",SD:"AF",SH:"AF",SL:"AF",SN:"AF",SO:"AF",SS:"AF",ST:"AF",SZ:"AF",TD:"AF",
  TG:"AF",TN:"AF",TZ:"AF",UG:"AF",YT:"AF",ZA:"AF",ZM:"AF",ZW:"AF",
  // North America
  AG:"NA",AI:"NA",AW:"NA",BB:"NA",BL:"NA",BM:"NA",BS:"NA",BZ:"NA",CA:"NA",CR:"NA",
  CU:"NA",CW:"NA",DM:"NA",DO:"NA",GD:"NA",GL:"NA",GP:"NA",GT:"NA",HN:"NA",HT:"NA",
  JM:"NA",KN:"NA",KY:"NA",LC:"NA",MF:"NA",MQ:"NA",MS:"NA",MX:"NA",NI:"NA",PA:"NA",
  PM:"NA",PR:"NA",SV:"NA",SX:"NA",TC:"NA",TT:"NA",US:"NA",VC:"NA",VG:"NA",VI:"NA",
  // South America
  AR:"SA",BO:"SA",BR:"SA",CL:"SA",CO:"SA",EC:"SA",FK:"SA",GF:"SA",GY:"SA",PE:"SA",
  PY:"SA",SR:"SA",UY:"SA",VE:"SA",
  // Oceania
  AS:"OC",AU:"OC",CK:"OC",FJ:"OC",FM:"OC",GU:"OC",KI:"OC",MH:"OC",MP:"OC",NC:"OC",
  NF:"OC",NR:"OC",NU:"OC",NZ:"OC",PF:"OC",PG:"OC",PW:"OC",SB:"OC",TK:"OC",TO:"OC",
  TV:"OC",VU:"OC",WF:"OC",WS:"OC",
  // Antarctica
  AQ:"AN",
};

const CONTINENT_NAMES_TO_CODE: Record<string, string> = {
  europe: "EU", european: "EU",
  asia: "AS", asian: "AS",
  africa: "AF", african: "AF",
  "north america": "NA", "northern america": "NA",
  "south america": "SA",
  oceania: "OC", australia: "OC",
  antarctica: "AN",
};

export function continentNameToCode(name?: string): string | null {
  if (!name) return null;
  return CONTINENT_NAMES_TO_CODE[name.trim().toLowerCase()] || null;
}

export function normalize(s: string): string {
  return (s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9а-яё\s]/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// City and country aliases live in a dedicated curated file (~200 cities, ~100 countries).
import { CITY_ALIASES, COUNTRY_ALIASES } from "./locationAliases.ts";

/** Returns the set of normalized aliases for a name given an aliases dict. */
function aliasesFor(name: string, dict: Record<string, string[]>): Set<string> {
  const norm = normalize(name);
  const out = new Set<string>([norm]);
  const direct = dict[norm];
  if (direct) direct.forEach((a) => out.add(normalize(a)));
  for (const [canonical, aliases] of Object.entries(dict)) {
    if (canonical === norm) continue;
    if (aliases.some((a) => normalize(a) === norm)) {
      out.add(canonical);
      aliases.forEach((a) => out.add(normalize(a)));
    }
  }
  return out;
}

/** Returns the set of normalized aliases for a city name (including itself). */
export function cityAliases(city: string): Set<string> {
  return aliasesFor(city, CITY_ALIASES);
}

/** Returns the set of normalized aliases for a country name (including itself). */
export function countryAliases(country: string): Set<string> {
  return aliasesFor(country, COUNTRY_ALIASES);
}

interface AddressComponent {
  long_name: string;
  short_name: string;
  types: string[];
}

interface PlaceDetailsResult {
  components: AddressComponent[];
  formatted: string;
  countryCode: string | null;
  lat: number | null;
  lng: number | null;
}

// In-memory per-invocation cache (process-local).
const detailsCache = new Map<string, PlaceDetailsResult | null>();

export async function fetchPlaceDetails(googlePlaceId: string): Promise<PlaceDetailsResult | null> {
  if (!googlePlaceId) return null;
  if (detailsCache.has(googlePlaceId)) return detailsCache.get(googlePlaceId) || null;

  // Try persistent cache first (90-day TTL). On miss, helper will hit Google
  // and write through. Failures fall through to direct Google call.
  try {
    const { getCachedPlaceDetails } = await import("./placesCache.ts");
    const cached = await getCachedPlaceDetails(googlePlaceId);
    if (cached?.data) {
      const components: AddressComponent[] = cached.data.address_components || [];
      const result: PlaceDetailsResult = {
        components,
        formatted: cached.formatted_address || cached.data.formatted_address || "",
        countryCode: cached.country_code,
        lat: cached.latitude != null ? Number(cached.latitude) : null,
        lng: cached.longitude != null ? Number(cached.longitude) : null,
      };
      detailsCache.set(googlePlaceId, result);
      return result;
    }
  } catch (err) {
    console.warn(`[locationValidator] persistent cache lookup failed for ${googlePlaceId}, falling back:`, String(err));
  }

  if (!GOOGLE_PLACES_API_KEY) return null;

  try {
    const url = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${googlePlaceId}&fields=address_components,formatted_address,geometry&key=${GOOGLE_PLACES_API_KEY}`;
    const res = await fetch(url);
    const data = await res.json();
    if (data.status !== "OK" || !data.result) {
      detailsCache.set(googlePlaceId, null);
      return null;
    }
    const components: AddressComponent[] = data.result.address_components || [];
    const countryComp = components.find((c) => c.types?.includes("country"));
    const loc = data.result.geometry?.location;
    const result: PlaceDetailsResult = {
      components,
      formatted: data.result.formatted_address || "",
      countryCode: countryComp?.short_name?.toUpperCase() || null,
      lat: loc?.lat ?? null,
      lng: loc?.lng ?? null,
    };
    detailsCache.set(googlePlaceId, result);
    return result;
  } catch (err) {
    console.warn(`[locationValidator] details fetch failed for ${googlePlaceId}:`, String(err));
    return null;
  }
}

/** Haversine distance in km between two lat/lng pairs. */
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
 * Verify a Google place is inside the expected location context.
 * Returns true on success OR when we cannot determine (fail-open).
 *
 * If `coordCheck` is provided, additionally verify the place's coordinates
 * are within `radiusKm` of the city center. This catches places that have
 * the right city name in their address but are physically far away (e.g.
 * "Paris, Texas" or a suburban duplicate).
 */
export async function verifyPlaceInLocation(
  googlePlaceId: string,
  ctx: LocationContext,
  coordCheck?: { centerLat: number; centerLng: number; radiusKm: number },
  knownLatLng?: { lat: number; lng: number } | null,
): Promise<{ ok: boolean; reason?: string; lat?: number; lng?: number }> {
  if (ctx.type === "unknown") return { ok: true };

  // FAST PATH: if we have a coord check AND known coords from the AI candidate,
  // validate by distance only — no Google Place Details call. Saves ~$17/1000 each.
  // Only safe for `city`/`region` (the radius-based contexts).
  if (
    coordCheck &&
    knownLatLng &&
    Number.isFinite(knownLatLng.lat) &&
    Number.isFinite(knownLatLng.lng) &&
    (ctx.type === "city" || ctx.type === "region")
  ) {
    const dist = haversineKm(coordCheck.centerLat, coordCheck.centerLng, knownLatLng.lat, knownLatLng.lng);
    if (dist <= coordCheck.radiusKm) {
      return { ok: true, lat: knownLatLng.lat, lng: knownLatLng.lng };
    }
    // Far from center — fall through to full check (city alias might still rescue,
    // but cheaper to just reject when coords are clearly wrong).
    return {
      ok: false,
      reason: `coord too far (fast-path): ${dist.toFixed(1)}km > ${coordCheck.radiusKm}km from center`,
      lat: knownLatLng.lat,
      lng: knownLatLng.lng,
    };
  }

  if (!GOOGLE_PLACES_API_KEY || !googlePlaceId) return { ok: true };

  const details = await fetchPlaceDetails(googlePlaceId);
  if (!details) return { ok: true }; // fail-open

  const formattedNorm = normalize(details.formatted);
  const componentValues = details.components
    .flatMap((c) => [c.long_name, c.short_name])
    .filter(Boolean)
    .map(normalize);

  const matchToken = (target?: string) =>
    !target || componentValues.some((v) => v === normalize(target) || v.includes(normalize(target))) ||
    formattedNorm.includes(normalize(target));

  // City matcher with transliteration aliases (Moscow ↔ Moskva ↔ Москва, etc.)
  const matchCity = (target?: string) => {
    if (!target) return true;
    const aliases = cityAliases(target);
    for (const a of aliases) {
      if (componentValues.some((v) => v === a || v.includes(a))) return true;
      if (formattedNorm.includes(a)) return true;
    }
    return false;
  };

  // Country matcher with aliases (Türkiye ↔ Turkey ↔ Турция, USA ↔ United States, etc.)
  const matchCountry = (target?: string) => {
    if (!target) return true;
    const aliases = countryAliases(target);
    for (const a of aliases) {
      if (componentValues.some((v) => v === a || v.includes(a))) return true;
      if (formattedNorm.includes(a)) return true;
    }
    return false;
  };

  // Country check (always required when type >= country)
  if (ctx.type === "country" || ctx.type === "region" || ctx.type === "city") {
    if (ctx.country && !matchCountry(ctx.country)) {
      return { ok: false, reason: `country mismatch: expected "${ctx.country}", got "${details.formatted}"` };
    }
  }

  // City check — uses alias-aware matcher
  if (ctx.type === "city") {
    if (ctx.city && !matchCity(ctx.city)) {
      // Last resort: if coords are within radius, accept anyway (suburb with weird name).
      if (coordCheck && details.lat != null && details.lng != null) {
        const d = haversineKm(coordCheck.centerLat, coordCheck.centerLng, details.lat, details.lng);
        if (d <= coordCheck.radiusKm) {
          return { ok: true, lat: details.lat, lng: details.lng };
        }
      }
      return { ok: false, reason: `city mismatch: expected "${ctx.city}", got "${details.formatted}"` };
    }
  }

  // Region check (administrative_area_level_1 / state / oblast)
  if (ctx.type === "region") {
    if (ctx.region && !matchToken(ctx.region)) {
      if (!formattedNorm.includes(normalize(ctx.region))) {
        return { ok: false, reason: `region mismatch: expected "${ctx.region}", got "${details.formatted}"` };
      }
    }
  }

  // Continent check
  if (ctx.type === "continent") {
    const expectedCode = continentNameToCode(ctx.continent);
    const cc = details.countryCode;
    const actualContinent = cc ? COUNTRY_TO_CONTINENT[cc] : null;
    if (expectedCode && actualContinent && actualContinent !== expectedCode) {
      return { ok: false, reason: `continent mismatch: expected ${expectedCode}, got ${actualContinent} (${cc})` };
    }
  }

  // Coordinate distance check (post-textual). Catches "right name, wrong city" cases.
  if (coordCheck && details.lat != null && details.lng != null) {
    const dist = haversineKm(coordCheck.centerLat, coordCheck.centerLng, details.lat, details.lng);
    if (dist > coordCheck.radiusKm) {
      return {
        ok: false,
        reason: `coord too far: ${dist.toFixed(1)}km > ${coordCheck.radiusKm}km from center`,
        lat: details.lat,
        lng: details.lng,
      };
    }
  }

  return { ok: true, lat: details.lat ?? undefined, lng: details.lng ?? undefined };
}

/**
 * Build a strict location requirement clause for AI prompts.
 */
export function locationPromptClause(ctx: LocationContext): string {
  if (ctx.type === "city" && ctx.city) {
    return `STRICT LOCATION REQUIREMENT: Every place MUST be physically located IN THE CITY of ${ctx.city}${ctx.country ? `, ${ctx.country}` : ""}. Do NOT include places from other cities, suburbs more than 30 km from the city center, or other countries. If you are unsure whether a place is in ${ctx.city}, DO NOT include it.`;
  }
  if (ctx.type === "region" && (ctx.region || ctx.city)) {
    const ref = ctx.region || `${ctx.city} region`;
    return `STRICT LOCATION REQUIREMENT: Every place MUST be in the region/area of ${ref}${ctx.country ? `, ${ctx.country}` : ""}. Within a single day, all places MUST be within 30 km of each other.`;
  }
  if (ctx.type === "country" && ctx.country) {
    return `STRICT LOCATION REQUIREMENT: Every place MUST be physically located IN THE COUNTRY of ${ctx.country}. Each day's places must be within 30 km of each other (one city or close cluster per day).`;
  }
  if (ctx.type === "continent" && ctx.continent) {
    return `STRICT LOCATION REQUIREMENT: Every place MUST be in the continent of ${ctx.continent}. Within a single day, ALL places MUST be within 30 km of each other (one city/area per day). Different days can be in different countries on this continent.`;
  }
  return "";
}
