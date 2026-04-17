-- Add location classification fields to trip_plans
ALTER TABLE public.trip_plans
  ADD COLUMN IF NOT EXISTS location_type text CHECK (location_type IN ('continent','country','region','city','unknown')),
  ADD COLUMN IF NOT EXISTS location_radius_km integer NOT NULL DEFAULT 30,
  ADD COLUMN IF NOT EXISTS location_region text;

-- Backfill location_type best-effort from existing location jsonb
UPDATE public.trip_plans
SET location_type = CASE
  WHEN location ? 'city'      AND coalesce(location->>'city','')      <> '' THEN 'city'
  WHEN location ? 'country'   AND coalesce(location->>'country','')   <> '' THEN 'country'
  WHEN location ? 'continent' AND coalesce(location->>'continent','') <> '' THEN 'continent'
  ELSE 'unknown'
END
WHERE location_type IS NULL;

-- Helpful index for backfill scans
CREATE INDEX IF NOT EXISTS idx_trip_plans_location_type ON public.trip_plans (location_type);
CREATE INDEX IF NOT EXISTS idx_trip_plan_places_plan_day ON public.trip_plan_places (trip_plan_id, day_number, order_number);