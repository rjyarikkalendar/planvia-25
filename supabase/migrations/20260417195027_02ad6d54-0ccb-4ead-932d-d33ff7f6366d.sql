ALTER TABLE public.trip_plans
  ADD COLUMN IF NOT EXISTS cache_seed integer NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_trip_plans_location_seed
  ON public.trip_plans (location_region, cache_seed)
  WHERE location_region IS NOT NULL;