-- Backfill total_days_planned for plans where it is NULL,
-- using the count of distinct day_number from trip_plan_places.
-- Fallback to days_generated, then 1, if no places yet.
UPDATE public.trip_plans tp
SET total_days_planned = COALESCE(
  (SELECT COUNT(DISTINCT day_number)::int
   FROM public.trip_plan_places
   WHERE trip_plan_id = tp.id),
  NULLIF(tp.days_generated, 0),
  1
)
WHERE tp.total_days_planned IS NULL;

-- For any plans where the subquery returned 0 (no places at all), fall back further
UPDATE public.trip_plans
SET total_days_planned = GREATEST(COALESCE(NULLIF(days_generated, 0), 1), 1)
WHERE total_days_planned IS NULL OR total_days_planned = 0;