// Translates legacy Google Places web-service calls (maps.googleapis.com/maps/api/place/*)
// into Places API (New) calls and returns legacy-shaped JSON, so existing call sites keep working.
// Import once for its side effect: `import "../_shared/placesNewShim.ts";`

const LEGACY_PREFIX = "https://maps.googleapis.com/maps/api/place/";
const NEW_BASE = "https://places.googleapis.com/v1";

const FIELD_MAP: Record<string, string> = {
  place_id: "id",
  name: "displayName",
  formatted_address: "formattedAddress",
  geometry: "location",
  rating: "rating",
  user_ratings_total: "userRatingCount",
  formatted_phone_number: "nationalPhoneNumber",
  international_phone_number: "internationalPhoneNumber",
  website: "websiteUri",
  opening_hours: "regularOpeningHours",
  current_opening_hours: "currentOpeningHours",
  photos: "photos",
  address_components: "addressComponents",
  types: "types",
  url: "googleMapsUri",
  price_level: "priceLevel",
  business_status: "businessStatus",
  editorial_summary: "editorialSummary",
  reviews: "reviews",
  vicinity: "shortFormattedAddress",
  utc_offset: "utcOffsetMinutes",
};

const PRICE: Record<string, number> = {
  PRICE_LEVEL_FREE: 0, PRICE_LEVEL_INEXPENSIVE: 1, PRICE_LEVEL_MODERATE: 2,
  PRICE_LEVEL_EXPENSIVE: 3, PRICE_LEVEL_VERY_EXPENSIVE: 4,
};

function mapFields(legacy: string | null, prefix: string): string {
  const list = (legacy || "place_id,name,formatted_address,geometry")
    .split(",").map((f) => f.trim().split("/")[0]).filter(Boolean);
  const out = new Set<string>();
  for (const f of list) {
    const n = FIELD_MAP[f];
    if (n) out.add(prefix + n);
  }
  out.add(prefix + "id");
  return [...out].join(",");
}

function toLegacy(p: any): any {
  if (!p) return null;
  const r: any = { place_id: p.id };
  if (p.displayName) r.name = p.displayName.text;
  if (p.formattedAddress) r.formatted_address = p.formattedAddress;
  if (p.shortFormattedAddress) r.vicinity = p.shortFormattedAddress;
  if (p.location) r.geometry = { location: { lat: p.location.latitude, lng: p.location.longitude } };
  if (p.rating != null) r.rating = p.rating;
  if (p.userRatingCount != null) r.user_ratings_total = p.userRatingCount;
  if (p.nationalPhoneNumber) r.formatted_phone_number = p.nationalPhoneNumber;
  if (p.internationalPhoneNumber) r.international_phone_number = p.internationalPhoneNumber;
  if (p.websiteUri) r.website = p.websiteUri;
  if (p.googleMapsUri) r.url = p.googleMapsUri;
  if (p.types) r.types = p.types;
  if (p.businessStatus) r.business_status = p.businessStatus;
  if (p.priceLevel) r.price_level = PRICE[p.priceLevel];
  if (p.utcOffsetMinutes != null) r.utc_offset = p.utcOffsetMinutes;
  if (p.editorialSummary) r.editorial_summary = { overview: p.editorialSummary.text };
  const hours = p.regularOpeningHours || p.currentOpeningHours;
  if (hours) {
    r.opening_hours = { open_now: hours.openNow, weekday_text: hours.weekdayDescriptions || [] };
    if (p.currentOpeningHours) r.current_opening_hours = r.opening_hours;
  }
  if (p.addressComponents) {
    r.address_components = p.addressComponents.map((c: any) => ({
      long_name: c.longText, short_name: c.shortText, types: c.types || [],
    }));
  }
  if (p.photos) {
    r.photos = p.photos.map((ph: any) => ({
      // The New API photo resource name stands in for the legacy photo_reference.
      photo_reference: ph.name,
      width: ph.widthPx,
      height: ph.heightPx,
      html_attributions: (ph.authorAttributions || []).map((a: any) =>
        `<a href="${a.uri}">${a.displayName}</a>`),
    }));
  }
  if (p.reviews) {
    r.reviews = p.reviews.map((rv: any) => ({
      author_name: rv.authorAttribution?.displayName,
      rating: rv.rating,
      text: rv.text?.text || rv.originalText?.text || "",
      relative_time_description: rv.relativePublishTimeDescription,
      time: rv.publishTime ? Math.floor(Date.parse(rv.publishTime) / 1000) : undefined,
    }));
  }
  return r;
}

function parseBias(raw: string | null, location: string | null, radius: string | null): any | undefined {
  let lat: number | undefined, lng: number | undefined, rad = 50000;
  if (raw) {
    const circle = raw.match(/^circle:(\d+(?:\.\d+)?)@(-?[\d.]+),(-?[\d.]+)$/);
    const point = raw.match(/^point:(-?[\d.]+),(-?[\d.]+)$/);
    if (circle) { rad = Number(circle[1]); lat = Number(circle[2]); lng = Number(circle[3]); }
    else if (point) { lat = Number(point[1]); lng = Number(point[2]); rad = 1000; }
  } else if (location) {
    const [a, b] = location.split(",").map(Number);
    lat = a; lng = b; if (radius) rad = Number(radius);
  }
  if (lat == null || lng == null || isNaN(lat) || isNaN(lng)) return undefined;
  return { circle: { center: { latitude: lat, longitude: lng }, radius: Math.min(Math.max(rad, 1), 50000) } };
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function statusFromError(status: number): string {
  if (status === 403 || status === 401) return "REQUEST_DENIED";
  if (status === 429) return "OVER_QUERY_LIMIT";
  if (status === 404) return "NOT_FOUND";
  return status === 400 ? "INVALID_REQUEST" : "UNKNOWN_ERROR";
}

const realFetch = globalThis.fetch.bind(globalThis);

async function handle(urlStr: string): Promise<Response> {
  const u = new URL(urlStr);
  const kind = u.pathname.replace("/maps/api/place/", "").replace(/\/json$/, "");
  const q = u.searchParams;
  const key = q.get("key") || "";
  const lang = q.get("language") || undefined;

  if (kind === "photo") {
    const ref = q.get("photo_reference") || "";
    const w = q.get("maxwidth") || "800";
    if (!ref.startsWith("places/")) return new Response("legacy photo reference unsupported", { status: 404 });
    return realFetch(`${NEW_BASE}/${ref}/media?maxWidthPx=${w}&key=${encodeURIComponent(key)}`);
  }

  const headers = { "Content-Type": "application/json", "X-Goog-Api-Key": key } as Record<string, string>;

  if (kind === "details") {
    const id = q.get("place_id") || "";
    headers["X-Goog-FieldMask"] = mapFields(q.get("fields"), "");
    const res = await realFetch(`${NEW_BASE}/places/${encodeURIComponent(id)}${lang ? `?languageCode=${lang}` : ""}`, { headers });
    if (!res.ok) {
      const t = await res.text();
      console.error(`[places-new] details ${res.status}: ${t.slice(0, 300)}`);
      return json({ status: statusFromError(res.status), error_message: t.slice(0, 300) });
    }
    return json({ status: "OK", result: toLegacy(await res.json()) });
  }

  if (kind === "findplacefromtext" || kind === "textsearch") {
    const textQuery = q.get("input") || q.get("query") || "";
    const bias = parseBias(q.get("locationbias"), q.get("location"), q.get("radius"));
    const isFind = kind === "findplacefromtext";
    headers["X-Goog-FieldMask"] = isFind
      ? mapFields(q.get("fields"), "places.")
      : mapFields("place_id,name,formatted_address,geometry,rating,user_ratings_total,photos,types", "places.");
    const body: any = { textQuery, pageSize: isFind ? 1 : 20 };
    if (lang) body.languageCode = lang;
    if (bias) body.locationBias = bias;
    const res = await realFetch(`${NEW_BASE}/places:searchText`, { method: "POST", headers, body: JSON.stringify(body) });
    if (!res.ok) {
      const t = await res.text();
      console.error(`[places-new] searchText ${res.status}: ${t.slice(0, 300)}`);
      return json({ status: statusFromError(res.status), error_message: t.slice(0, 300) });
    }
    const places = ((await res.json()).places || []).map(toLegacy);
    const status = places.length ? "OK" : "ZERO_RESULTS";
    return json(isFind ? { status, candidates: places } : { status, results: places });
  }

  return realFetch(urlStr);
}

const g = globalThis as any;
if (!g.__placesNewShim) {
  g.__placesNewShim = true;
  globalThis.fetch = ((input: any, init?: any) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input?.url;
    if (typeof url === "string" && url.startsWith(LEGACY_PREFIX)) return handle(url);
    return realFetch(input, init);
  }) as typeof fetch;
}

export {};
