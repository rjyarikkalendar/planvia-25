
-- ============================================
-- 1. plan_creation_log
-- ============================================
CREATE TABLE IF NOT EXISTS public.plan_creation_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ip_hash TEXT,
  fingerprint TEXT,
  trip_plan_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_plan_creation_log_user ON public.plan_creation_log(user_id);
CREATE INDEX IF NOT EXISTS idx_plan_creation_log_ip ON public.plan_creation_log(ip_hash);
CREATE INDEX IF NOT EXISTS idx_plan_creation_log_fp ON public.plan_creation_log(fingerprint);

GRANT SELECT ON public.plan_creation_log TO authenticated;
GRANT ALL ON public.plan_creation_log TO service_role;

ALTER TABLE public.plan_creation_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users_view_own_creation_log" ON public.plan_creation_log
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

-- ============================================
-- 2. user_subscriptions
-- ============================================
CREATE TABLE IF NOT EXISTS public.user_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  stripe_customer_id TEXT,
  stripe_subscription_id TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'inactive',
  plan_tier TEXT NOT NULL DEFAULT 'free',
  current_period_start TIMESTAMPTZ,
  current_period_end TIMESTAMPTZ,
  cancel_at_period_end BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_subscriptions_user ON public.user_subscriptions(user_id);
CREATE INDEX IF NOT EXISTS idx_user_subscriptions_status ON public.user_subscriptions(status);

GRANT SELECT ON public.user_subscriptions TO authenticated;
GRANT ALL ON public.user_subscriptions TO service_role;

ALTER TABLE public.user_subscriptions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users_view_own_subscription" ON public.user_subscriptions
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE TRIGGER trg_user_subscriptions_updated_at
  BEFORE UPDATE ON public.user_subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================
-- 3. Roles
-- ============================================
DO $$ BEGIN
  CREATE TYPE public.app_role AS ENUM ('admin', 'moderator', 'user');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);

GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users_view_own_roles" ON public.user_roles
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  )
$$;

-- Assign admin role to rjyarik@gmail.com if user exists
INSERT INTO public.user_roles (user_id, role)
SELECT id, 'admin'::public.app_role
FROM auth.users
WHERE lower(email) = 'rjyarik@gmail.com'
ON CONFLICT (user_id, role) DO NOTHING;

-- ============================================
-- 4. has_active_subscription helper
-- ============================================
CREATE OR REPLACE FUNCTION public.has_active_subscription(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_subscriptions
    WHERE user_id = _user_id
      AND status IN ('active', 'trialing')
      AND (current_period_end IS NULL OR current_period_end > now())
  )
$$;

-- ============================================
-- 5. can_create_plan
-- ============================================
CREATE OR REPLACE FUNCTION public.can_create_plan(
  _user_id uuid,
  _ip_hash text,
  _fingerprint text
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count int;
  v_limit int;
  v_reason text;
BEGIN
  -- Authorized user
  IF _user_id IS NOT NULL THEN
    -- Admin bypass
    IF public.has_role(_user_id, 'admin') THEN
      RETURN jsonb_build_object('allowed', true, 'used', 0, 'limit', -1, 'tier', 'admin');
    END IF;

    -- Active subscription bypass
    IF public.has_active_subscription(_user_id) THEN
      RETURN jsonb_build_object('allowed', true, 'used', 0, 'limit', -1, 'tier', 'plus');
    END IF;

    SELECT COUNT(*)::int INTO v_count
    FROM public.trip_plans
    WHERE user_id = _user_id
      AND access = 'PERSON'::access;

    v_limit := 5;
    IF v_count >= v_limit THEN
      RETURN jsonb_build_object(
        'allowed', false,
        'reason', 'upgrade_required',
        'used', v_count,
        'limit', v_limit,
        'tier', 'free'
      );
    END IF;

    RETURN jsonb_build_object(
      'allowed', true,
      'used', v_count,
      'limit', v_limit,
      'tier', 'free'
    );
  END IF;

  -- Anonymous: limit 1 by ip_hash OR fingerprint
  IF _ip_hash IS NULL AND _fingerprint IS NULL THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'reason', 'missing_identity',
      'used', 0,
      'limit', 1,
      'tier', 'anon'
    );
  END IF;

  SELECT COUNT(*)::int INTO v_count
  FROM public.plan_creation_log
  WHERE user_id IS NULL
    AND (
      (_ip_hash IS NOT NULL AND ip_hash = _ip_hash)
      OR (_fingerprint IS NOT NULL AND fingerprint = _fingerprint)
    );

  v_limit := 1;
  IF v_count >= v_limit THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'reason', 'login_required',
      'used', v_count,
      'limit', v_limit,
      'tier', 'anon'
    );
  END IF;

  RETURN jsonb_build_object(
    'allowed', true,
    'used', v_count,
    'limit', v_limit,
    'tier', 'anon'
  );
END;
$$;

-- ============================================
-- 6. log_plan_creation helper (service role)
-- ============================================
CREATE OR REPLACE FUNCTION public.log_plan_creation(
  _user_id uuid,
  _ip_hash text,
  _fingerprint text,
  _trip_plan_id uuid
)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  INSERT INTO public.plan_creation_log (user_id, ip_hash, fingerprint, trip_plan_id)
  VALUES (_user_id, _ip_hash, _fingerprint, _trip_plan_id);
$$;
