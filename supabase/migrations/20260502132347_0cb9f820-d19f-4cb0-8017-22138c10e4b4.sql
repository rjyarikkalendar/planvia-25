-- Persistent cache for Google Place Details responses.
-- Goal: reduce repeated calls to Google Place Details / Find Place during
-- plan generation, enrichment, and add-places flows. TTL = 90 days.

CREATE TABLE IF NOT EXISTS public.google_places_cache (
  google_place_id text PRIMARY KEY,
  -- Full normalized payload we care about (name, formatted_address,
  -- address_components, geometry, rating, types, photos refs, website, phone,
  -- editorial_summary, opening_hours, etc.)
  data jsonb NOT NULL,
  -- Light-weight derived columns for quick filtering and to power
  -- haversine/coord checks without parsing the full jsonb.
  name text,
  formatted_address text,
  country_code text,
  latitude numeric,
  longitude numeric,
  -- Cache freshness fields
  fetched_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '90 days'),
  -- Bookkeeping
  hit_count integer NOT NULL DEFAULT 0,
  last_hit_at timestamptz,
  source text NOT NULL DEFAULT 'place_details',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_google_places_cache_expires
  ON public.google_places_cache (expires_at);

CREATE INDEX IF NOT EXISTS idx_google_places_cache_country
  ON public.google_places_cache (country_code);

-- updated_at trigger reuses existing helper
DROP TRIGGER IF EXISTS google_places_cache_updated_at ON public.google_places_cache;
CREATE TRIGGER google_places_cache_updated_at
  BEFORE UPDATE ON public.google_places_cache
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- RLS: read is public (so edge functions and even authenticated front-end could
-- inspect), writes are limited to authenticated role (edge functions use the
-- service role key which bypasses RLS anyway).
ALTER TABLE public.google_places_cache ENABLE ROW LEVEL SECURITY;

CREATE POLICY "google_places_cache readable by everyone"
  ON public.google_places_cache
  FOR SELECT
  USING (true);

CREATE POLICY "google_places_cache writable by authenticated"
  ON public.google_places_cache
  FOR INSERT
  WITH CHECK (auth.role() = 'authenticated');

CREATE POLICY "google_places_cache updatable by authenticated"
  ON public.google_places_cache
  FOR UPDATE
  USING (auth.role() = 'authenticated');