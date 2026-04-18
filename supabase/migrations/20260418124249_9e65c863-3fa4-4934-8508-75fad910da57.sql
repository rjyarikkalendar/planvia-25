
ALTER TABLE public.trip_plans REPLICA IDENTITY FULL;
ALTER TABLE public.trip_plan_places REPLICA IDENTITY FULL;
ALTER TABLE public.places REPLICA IDENTITY FULL;

ALTER PUBLICATION supabase_realtime ADD TABLE public.trip_plans;
ALTER PUBLICATION supabase_realtime ADD TABLE public.trip_plan_places;
ALTER PUBLICATION supabase_realtime ADD TABLE public.places;
