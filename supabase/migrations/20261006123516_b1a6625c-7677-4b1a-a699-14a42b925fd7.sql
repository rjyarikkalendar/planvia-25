CREATE OR REPLACE FUNCTION public.normalize_plan_days(p_plan_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF p_plan_id IS NULL THEN RETURN; END IF;
  WITH m AS (
    SELECT day_number AS old_d, DENSE_RANK() OVER (ORDER BY day_number) AS new_d
    FROM (SELECT DISTINCT day_number FROM public.trip_plan_places WHERE trip_plan_id = p_plan_id) d
  )
  UPDATE public.trip_plan_places t SET day_number = m.new_d
  FROM m WHERE t.trip_plan_id = p_plan_id AND t.day_number = m.old_d AND m.old_d <> m.new_d;
END; $$;

CREATE OR REPLACE FUNCTION public.trg_normalize_days_new()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record;
BEGIN
  IF pg_trigger_depth() > 1 THEN RETURN NULL; END IF;
  FOR r IN SELECT DISTINCT trip_plan_id FROM new_rows LOOP
    PERFORM public.normalize_plan_days(r.trip_plan_id);
  END LOOP;
  RETURN NULL;
END; $$;

CREATE OR REPLACE FUNCTION public.trg_normalize_days_old()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record;
BEGIN
  IF pg_trigger_depth() > 1 THEN RETURN NULL; END IF;
  FOR r IN SELECT DISTINCT trip_plan_id FROM old_rows LOOP
    PERFORM public.normalize_plan_days(r.trip_plan_id);
  END LOOP;
  RETURN NULL;
END; $$;

CREATE TRIGGER trip_plan_places_normalize_ins AFTER INSERT ON public.trip_plan_places
  REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION public.trg_normalize_days_new();
CREATE TRIGGER trip_plan_places_normalize_upd AFTER UPDATE ON public.trip_plan_places
  REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION public.trg_normalize_days_new();
CREATE TRIGGER trip_plan_places_normalize_del AFTER DELETE ON public.trip_plan_places
  REFERENCING OLD TABLE AS old_rows FOR EACH STATEMENT EXECUTE FUNCTION public.trg_normalize_days_old();

REVOKE EXECUTE ON FUNCTION public.normalize_plan_days(uuid) FROM PUBLIC, anon, authenticated;