CREATE TABLE public.subscription_plans (
  id text PRIMARY KEY,
  tier text NOT NULL DEFAULT 'plus',
  months integer NOT NULL,
  price_cents integer NOT NULL,
  currency text NOT NULL DEFAULT 'eur',
  is_default boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  ios_product_id text,
  name jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.subscription_plans TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.subscription_plans TO authenticated;
GRANT ALL ON public.subscription_plans TO service_role;
ALTER TABLE public.subscription_plans ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone reads active plans" ON public.subscription_plans FOR SELECT USING (is_active OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "Admins manage plans" ON public.subscription_plans FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE TRIGGER trg_subscription_plans_updated BEFORE UPDATE ON public.subscription_plans FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.subscription_features (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tier text NOT NULL DEFAULT 'plus',
  sort_order integer NOT NULL DEFAULT 0,
  text jsonb NOT NULL DEFAULT '{}'::jsonb,
  platforms text[] NOT NULL DEFAULT ARRAY['web','ios'],
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.subscription_features TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.subscription_features TO authenticated;
GRANT ALL ON public.subscription_features TO service_role;
ALTER TABLE public.subscription_features ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone reads active features" ON public.subscription_features FOR SELECT USING (is_active OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "Admins manage features" ON public.subscription_features FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE TRIGGER trg_subscription_features_updated BEFORE UPDATE ON public.subscription_features FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.app_limits (
  key text PRIMARY KEY,
  value integer NOT NULL,
  description text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.app_limits TO anon, authenticated;
GRANT UPDATE ON public.app_limits TO authenticated;
GRANT ALL ON public.app_limits TO service_role;
ALTER TABLE public.app_limits ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone reads limits" ON public.app_limits FOR SELECT USING (true);
CREATE POLICY "Admins update limits" ON public.app_limits FOR UPDATE TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE TRIGGER trg_app_limits_updated BEFORE UPDATE ON public.app_limits FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

INSERT INTO public.subscription_plans (id, months, price_cents, is_default, sort_order, ios_product_id, name) VALUES
 ('monthly',1,499,false,1,'com.planvia.plus.monthly','{"en":"1 month","ru":"1 месяц","es":"1 mes","de":"1 Monat"}'),
 ('quarterly',3,1099,true,2,'com.planvia.plus.quarterly','{"en":"3 months","ru":"3 месяца","es":"3 meses","de":"3 Monate"}'),
 ('yearly',12,2999,false,3,'com.planvia.plus.yearly','{"en":"1 year","ru":"1 год","es":"1 año","de":"1 Jahr"}');

INSERT INTO public.subscription_features (sort_order, text, platforms) VALUES
 (1,'{"en":"Unlimited plans","ru":"Безлимит планов","es":"Planes ilimitados","de":"Unbegrenzte Reisepläne"}',ARRAY['web','ios']),
 (2,'{"en":"Unlimited AI concierge","ru":"AI-консьерж без ограничений","es":"Concierge IA sin límites","de":"KI-Concierge ohne Limits"}',ARRAY['web','ios']),
 (3,'{"en":"PDF export & offline access","ru":"PDF-экспорт и офлайн-доступ","es":"Exportar PDF y acceso offline","de":"PDF-Export & Offline-Zugriff"}',ARRAY['web','ios']),
 (4,'{"en":"Priority generation","ru":"Приоритетная генерация","es":"Generación prioritaria","de":"Bevorzugte Erstellung"}',ARRAY['web','ios']);

INSERT INTO public.app_limits (key, value, description) VALUES
 ('free_plans_per_user',5,'Saved plans for signed-in free users'),
 ('anon_plans_per_device',5,'Plans for guests per device/IP'),
 ('concierge_free_questions',3,'Free AI concierge questions per plan');

CREATE OR REPLACE FUNCTION public.get_app_limit(_key text, _default int)
RETURNS int LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT COALESCE((SELECT value FROM public.app_limits WHERE key = _key), _default) $$;

CREATE OR REPLACE FUNCTION public.can_create_plan(_user_id uuid, _ip_hash text, _fingerprint text)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v_count int; v_limit int;
BEGIN
  IF _user_id IS NOT NULL THEN
    IF public.has_role(_user_id, 'admin') THEN
      RETURN jsonb_build_object('allowed', true, 'used', 0, 'limit', -1, 'tier', 'admin');
    END IF;
    IF public.has_active_subscription(_user_id) THEN
      RETURN jsonb_build_object('allowed', true, 'used', 0, 'limit', -1, 'tier', 'plus');
    END IF;
    SELECT COUNT(*)::int INTO v_count FROM public.trip_plans WHERE user_id = _user_id AND access = 'PERSON'::access;
    v_limit := public.get_app_limit('free_plans_per_user', 5);
    IF v_count >= v_limit THEN
      RETURN jsonb_build_object('allowed', false, 'reason', 'upgrade_required', 'used', v_count, 'limit', v_limit, 'tier', 'free');
    END IF;
    RETURN jsonb_build_object('allowed', true, 'used', v_count, 'limit', v_limit, 'tier', 'free');
  END IF;

  v_limit := public.get_app_limit('anon_plans_per_device', 5);
  IF _ip_hash IS NULL AND _fingerprint IS NULL THEN
    RETURN jsonb_build_object('allowed', true, 'used', 0, 'limit', v_limit, 'tier', 'anon');
  END IF;
  SELECT COUNT(*)::int INTO v_count FROM public.plan_creation_log
  WHERE user_id IS NULL AND ((_ip_hash IS NOT NULL AND ip_hash = _ip_hash) OR (_fingerprint IS NOT NULL AND fingerprint = _fingerprint));
  IF v_count >= v_limit THEN
    RETURN jsonb_build_object('allowed', false, 'reason', 'login_required', 'used', v_count, 'limit', v_limit, 'tier', 'anon');
  END IF;
  RETURN jsonb_build_object('allowed', true, 'used', v_count, 'limit', v_limit, 'tier', 'anon');
END;
$function$;