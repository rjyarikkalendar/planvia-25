
ALTER TABLE public.trip_plans ADD COLUMN IF NOT EXISTS session_fingerprint text;
CREATE INDEX IF NOT EXISTS idx_trip_plans_temp_updated ON public.trip_plans (updated_at) WHERE access = 'TEMPORARY';
CREATE INDEX IF NOT EXISTS idx_trip_plans_session_fp ON public.trip_plans (session_fingerprint) WHERE access = 'TEMPORARY';

CREATE OR REPLACE FUNCTION public.touch_trip_plans_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END; $$;

DROP TRIGGER IF EXISTS trg_trip_plans_touch ON public.trip_plans;
CREATE TRIGGER trg_trip_plans_touch BEFORE UPDATE ON public.trip_plans
  FOR EACH ROW EXECUTE FUNCTION public.touch_trip_plans_updated_at();

CREATE OR REPLACE FUNCTION public.touch_parent_trip_plan()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id uuid;
BEGIN
  v_id := COALESCE(NEW.trip_plan_id, OLD.trip_plan_id);
  IF v_id IS NOT NULL THEN
    UPDATE public.trip_plans SET updated_at = NOW() WHERE id = v_id;
  END IF;
  RETURN COALESCE(NEW, OLD);
END; $$;

DROP TRIGGER IF EXISTS trg_trip_plan_places_touch_parent ON public.trip_plan_places;
CREATE TRIGGER trg_trip_plan_places_touch_parent AFTER INSERT OR UPDATE OR DELETE ON public.trip_plan_places
  FOR EACH ROW EXECUTE FUNCTION public.touch_parent_trip_plan();
