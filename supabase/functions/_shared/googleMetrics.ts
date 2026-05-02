// Lightweight per-invocation Google API call counter.
// Use to compare cost before/after optimizations across runs.
//
// Usage:
//   const m = startGoogleMetrics();
//   // ... do work that calls Google APIs (use trackedFetch wrapper) ...
//   logGoogleMetrics(m, "ai-trip-planner", { plan: planId });

export interface GoogleMetrics {
  find: number;       // findplacefromtext
  details: number;    // place/details/json
  photo: number;      // place/photo
  geocode: number;    // geocode/json
  textsearch: number; // place/textsearch/json
  other: number;
}

export function startGoogleMetrics(): GoogleMetrics {
  return { find: 0, details: 0, photo: 0, geocode: 0, textsearch: 0, other: 0 };
}

/** Categorize a Google Maps URL into a metric bucket. */
export function bumpForUrl(m: GoogleMetrics, url: string): void {
  if (url.includes("findplacefromtext")) m.find++;
  else if (url.includes("/place/details/")) m.details++;
  else if (url.includes("/place/photo")) m.photo++;
  else if (url.includes("/geocode/")) m.geocode++;
  else if (url.includes("/place/textsearch")) m.textsearch++;
  else if (url.includes("maps.googleapis.com")) m.other++;
}

/** Pretty-log the totals + breakdown. Safe to call even if no calls were made. */
export function logGoogleMetrics(
  m: GoogleMetrics,
  fnName: string,
  ctx: Record<string, unknown> = {},
): void {
  const total = m.find + m.details + m.photo + m.geocode + m.textsearch + m.other;
  if (total === 0) {
    console.log(`[google-cost] fn=${fnName} calls=0`);
    return;
  }
  const ctxStr = Object.entries(ctx)
    .filter(([, v]) => v != null && v !== "")
    .map(([k, v]) => `${k}=${String(v)}`)
    .join(" ");
  console.log(
    `[google-cost] fn=${fnName} calls=${total} find=${m.find} details=${m.details} photo=${m.photo} geocode=${m.geocode} textsearch=${m.textsearch} ${ctxStr}`.trim(),
  );
}
