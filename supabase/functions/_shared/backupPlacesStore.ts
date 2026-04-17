// Helpers for the public.backup_places pool — long-term reservoir of validated
// Google Places that can replace invalid AI-suggested places in future plans.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.48.1";

export interface BackupPlaceCandidate {
  google_place_id: string;
  name: string;
  address?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  city?: string | null;
  country?: string | null;
  country_code?: string | null;
  types?: string[] | null;
  rating?: number | null;
  photos?: string[] | null;
  place_details?: any;
}

/**
 * Insert or update a backup_places row. Idempotent on google_place_id.
 * Errors are swallowed (this is best-effort enrichment side-effect).
 */
export async function upsertBackupPlace(
  supabaseUrl: string,
  serviceRoleKey: string,
  cand: BackupPlaceCandidate,
): Promise<void> {
  if (!cand.google_place_id || !cand.name) return;
  try {
    const supabase = createClient(supabaseUrl, serviceRoleKey);
    await supabase.from("backup_places").upsert(
      {
        google_place_id: cand.google_place_id,
        name: cand.name,
        address: cand.address ?? null,
        latitude: cand.latitude ?? null,
        longitude: cand.longitude ?? null,
        city: cand.city ?? null,
        country: cand.country ?? null,
        country_code: cand.country_code ?? null,
        types: cand.types ?? null,
        rating: cand.rating ?? null,
        photos: cand.photos ?? null,
        place_details: cand.place_details ?? null,
      },
      { onConflict: "google_place_id", ignoreDuplicates: false },
    );
  } catch (e) {
    console.warn("[backupPlaces] upsert failed:", String(e));
  }
}

/**
 * Find replacement candidates for a city, optionally filtered by category overlap.
 * Returns up to `limit` rows, excluding any names already used in the plan (case-insensitive).
 */
export async function findBackupCandidates(
  supabaseUrl: string,
  serviceRoleKey: string,
  opts: {
    city?: string | null;
    countryCode?: string | null;
    types?: string[];
    excludeNames?: string[];
    limit?: number;
  },
): Promise<BackupPlaceCandidate[]> {
  try {
    const supabase = createClient(supabaseUrl, serviceRoleKey);
    let q = supabase.from("backup_places").select("*").limit(opts.limit ?? 10);
    if (opts.city) q = q.ilike("city", opts.city);
    if (opts.countryCode) q = q.eq("country_code", opts.countryCode);
    if (opts.types && opts.types.length > 0) q = q.overlaps("types", opts.types);

    const { data, error } = await q;
    if (error) {
      console.warn("[backupPlaces] query failed:", error.message);
      return [];
    }
    const exclude = new Set((opts.excludeNames || []).map((n) => n.toLowerCase().trim()));
    return (data || []).filter((r: any) => !exclude.has((r.name || "").toLowerCase().trim()));
  } catch (e) {
    console.warn("[backupPlaces] query exception:", String(e));
    return [];
  }
}
