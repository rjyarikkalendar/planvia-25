// Shared helper: how many Google photos to download per place.
// Restaurants/cafes/bars don't need 3 photos in our UI — 2 is enough,
// saving ~33% of place/photo calls (~$2.33/1000 images).
//
// Anchor places (museums, landmarks, parks) keep 3 photos because the
// destination/route cards rely on richer imagery.

const FOOD_TYPES = new Set([
  "restaurant",
  "cafe",
  "bar",
  "bakery",
  "meal_takeaway",
  "meal_delivery",
  "food",
  "night_club",
]);

export function maxPhotosForTypes(types: string[] | undefined | null): number {
  if (!types || types.length === 0) return 3;
  for (const t of types) {
    if (FOOD_TYPES.has(t)) return 2;
  }
  return 3;
}

/**
 * Decide whether a place needs photo refresh.
 * Returns true only when the stored photo_references differ from the fresh
 * Google response — otherwise we skip the (paid) place/photo calls.
 */
export function photosUnchanged(
  storedRefs: string[] | undefined | null,
  freshRefs: string[] | undefined | null,
): boolean {
  if (!storedRefs || !freshRefs) return false;
  if (storedRefs.length === 0 || freshRefs.length === 0) return false;
  if (storedRefs.length !== freshRefs.length) return false;
  for (let i = 0; i < storedRefs.length; i++) {
    if (storedRefs[i] !== freshRefs[i]) return false;
  }
  return true;
}
