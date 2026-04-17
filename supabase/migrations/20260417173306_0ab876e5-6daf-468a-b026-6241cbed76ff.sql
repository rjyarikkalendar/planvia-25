
ALTER TABLE public.trip_plans
  ADD COLUMN IF NOT EXISTS generation_status text NOT NULL DEFAULT 'done',
  ADD COLUMN IF NOT EXISTS total_days_planned integer,
  ADD COLUMN IF NOT EXISTS days_generated integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS generation_error text;

-- Constrain values via trigger (CHECK on text)
ALTER TABLE public.trip_plans
  DROP CONSTRAINT IF EXISTS trip_plans_generation_status_chk;
ALTER TABLE public.trip_plans
  ADD CONSTRAINT trip_plans_generation_status_chk
  CHECK (generation_status IN ('pending','streaming','done','failed'));

CREATE INDEX IF NOT EXISTS idx_trip_plans_generation_status
  ON public.trip_plans(generation_status);
