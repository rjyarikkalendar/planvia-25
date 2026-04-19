-- Function to recalculate total_days_planned for a given plan
CREATE OR REPLACE FUNCTION public.recalc_total_days_planned(p_plan_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_days int;
BEGIN
  IF p_plan_id IS NULL THEN
    RETURN;
  END IF;

  SELECT COUNT(DISTINCT day_number)::int
    INTO v_days
  FROM public.trip_plan_places
  WHERE trip_plan_id = p_plan_id;

  -- Only update when we have a meaningful count; preserve existing value if no places yet
  IF v_days IS NOT NULL AND v_days > 0 THEN
    UPDATE public.trip_plans
       SET total_days_planned = v_days,
           updated_at = NOW()
     WHERE id = p_plan_id
       AND (total_days_planned IS DISTINCT FROM v_days);
  END IF;
END;
$$;

-- Trigger function: handle INSERT / UPDATE / DELETE on trip_plan_places
CREATE OR REPLACE FUNCTION public.trg_trip_plan_places_recalc_days()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF (TG_OP = 'DELETE') THEN
    PERFORM public.recalc_total_days_planned(OLD.trip_plan_id);
    RETURN OLD;
  ELSIF (TG_OP = 'UPDATE') THEN
    PERFORM public.recalc_total_days_planned(NEW.trip_plan_id);
    IF OLD.trip_plan_id IS DISTINCT FROM NEW.trip_plan_id THEN
      PERFORM public.recalc_total_days_planned(OLD.trip_plan_id);
    END IF;
    RETURN NEW;
  ELSE
    PERFORM public.recalc_total_days_planned(NEW.trip_plan_id);
    RETURN NEW;
  END IF;
END;
$$;

-- Drop old trigger if exists, then create
DROP TRIGGER IF EXISTS trip_plan_places_recalc_days ON public.trip_plan_places;

CREATE TRIGGER trip_plan_places_recalc_days
AFTER INSERT OR UPDATE OR DELETE ON public.trip_plan_places
FOR EACH ROW
EXECUTE FUNCTION public.trg_trip_plan_places_recalc_days();