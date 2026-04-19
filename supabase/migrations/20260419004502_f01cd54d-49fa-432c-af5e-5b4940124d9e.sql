-- Add views counter for trip plans (used for "popular" sort on /plans)
ALTER TABLE public.trip_plans
ADD COLUMN IF NOT EXISTS views_count integer NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_trip_plans_views_count
  ON public.trip_plans (views_count DESC);

-- Atomic increment function callable from the client (no auth required — public counter)
CREATE OR REPLACE FUNCTION public.increment_plan_views(plan_id uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.trip_plans
  SET views_count = COALESCE(views_count, 0) + 1
  WHERE id = plan_id;
$$;

-- Allow anonymous + authenticated users to call the RPC
GRANT EXECUTE ON FUNCTION public.increment_plan_views(uuid) TO anon, authenticated;