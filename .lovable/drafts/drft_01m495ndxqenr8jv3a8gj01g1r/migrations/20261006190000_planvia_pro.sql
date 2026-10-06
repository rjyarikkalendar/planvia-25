-- PlanVia Pro (Creator / Agency): profiles, published plans, clients, affiliate tracking, cashback ledger.

CREATE OR REPLACE FUNCTION public.has_pro_tier(_user_id uuid, _tier text DEFAULT NULL)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_role(_user_id, 'admin') OR EXISTS (
    SELECT 1 FROM public.user_subscriptions
    WHERE user_id = _user_id
      AND status IN ('active','trialing')
      AND (current_period_end IS NULL OR current_period_end > now())
      AND plan_tier LIKE CASE WHEN _tier IS NULL THEN 'pro\_%' ELSE 'pro\_' || _tier || '%' END
  )
$$;

-- Public creator/agency profile
CREATE TABLE public.pro_profiles (
  user_id uuid PRIMARY KEY,
  handle text NOT NULL UNIQUE CHECK (handle ~ '^[a-z0-9][a-z0-9_-]{2,29}$'),
  display_name text NOT NULL,
  bio text,
  logo_url text,
  accent_color text CHECK (accent_color IS NULL OR accent_color ~ '^#[0-9a-fA-F]{6}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.pro_profiles TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.pro_profiles TO authenticated;
GRANT ALL ON public.pro_profiles TO service_role;
ALTER TABLE public.pro_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Pro profiles are public" ON public.pro_profiles FOR SELECT USING (true);
CREATE POLICY "Pro users create own profile" ON public.pro_profiles FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id AND public.has_pro_tier(auth.uid()));
CREATE POLICY "Pro users update own profile" ON public.pro_profiles FOR UPDATE TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id AND public.has_pro_tier(auth.uid()));
CREATE POLICY "Pro users delete own profile" ON public.pro_profiles FOR DELETE TO authenticated
  USING (auth.uid() = user_id);
CREATE TRIGGER trg_pro_profiles_updated_at BEFORE UPDATE ON public.pro_profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Plans published on the Pro page
CREATE TABLE public.pro_published_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  trip_plan_id uuid NOT NULL UNIQUE REFERENCES public.trip_plans(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.pro_published_plans TO anon;
GRANT SELECT, INSERT, DELETE ON public.pro_published_plans TO authenticated;
GRANT ALL ON public.pro_published_plans TO service_role;
ALTER TABLE public.pro_published_plans ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Published plans are public" ON public.pro_published_plans FOR SELECT USING (true);
CREATE POLICY "Owners publish own plans" ON public.pro_published_plans FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id AND public.has_pro_tier(auth.uid())
    AND EXISTS (SELECT 1 FROM public.trip_plans tp WHERE tp.id = trip_plan_id AND tp.user_id = auth.uid())
  );
CREATE POLICY "Owners unpublish own plans" ON public.pro_published_plans FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- Agency clients
CREATE TABLE public.agency_clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id uuid NOT NULL,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
  email text CHECK (email IS NULL OR char_length(email) <= 255),
  notes text CHECK (notes IS NULL OR char_length(notes) <= 2000),
  trip_plan_ids uuid[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.agency_clients TO authenticated;
GRANT ALL ON public.agency_clients TO service_role;
ALTER TABLE public.agency_clients ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Agencies read own clients" ON public.agency_clients FOR SELECT TO authenticated
  USING (auth.uid() = agency_id);
CREATE POLICY "Agencies add clients" ON public.agency_clients FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = agency_id AND public.has_pro_tier(auth.uid(), 'agency'));
CREATE POLICY "Agencies update own clients" ON public.agency_clients FOR UPDATE TO authenticated
  USING (auth.uid() = agency_id) WITH CHECK (auth.uid() = agency_id);
CREATE POLICY "Agencies delete own clients" ON public.agency_clients FOR DELETE TO authenticated
  USING (auth.uid() = agency_id);

-- Views and partner clicks (written by edge function only)
CREATE TABLE public.affiliate_clicks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  sub_id text NOT NULL,
  trip_plan_id uuid,
  client_id uuid,
  kind text NOT NULL DEFAULT 'click' CHECK (kind IN ('view','click')),
  partner text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_affiliate_clicks_owner ON public.affiliate_clicks(owner_id, created_at DESC);
GRANT SELECT ON public.affiliate_clicks TO authenticated;
GRANT ALL ON public.affiliate_clicks TO service_role;
ALTER TABLE public.affiliate_clicks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read own clicks" ON public.affiliate_clicks FOR SELECT TO authenticated
  USING (auth.uid() = owner_id);

-- Confirmed / pending purchases imported from partner reports
CREATE TABLE public.affiliate_conversions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  partner text NOT NULL,
  external_id text NOT NULL,
  sub_id text NOT NULL,
  amount_eur numeric(12,2) NOT NULL DEFAULT 0,
  commission_eur numeric(12,2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','cancelled')),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (partner, external_id)
);
GRANT SELECT ON public.affiliate_conversions TO authenticated;
GRANT ALL ON public.affiliate_conversions TO service_role;
ALTER TABLE public.affiliate_conversions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read own conversions" ON public.affiliate_conversions FOR SELECT TO authenticated
  USING (auth.uid() = owner_id);

-- Cashback balance: positive = earned, negative = spent on subscription
CREATE TABLE public.cashback_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  amount_eur numeric(12,2) NOT NULL,
  kind text NOT NULL CHECK (kind IN ('earned','spent','adjustment')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','cancelled')),
  conversion_id uuid UNIQUE REFERENCES public.affiliate_conversions(id) ON DELETE SET NULL,
  stripe_ref text,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_cashback_ledger_user ON public.cashback_ledger(user_id, created_at DESC);
GRANT SELECT ON public.cashback_ledger TO authenticated;
GRANT ALL ON public.cashback_ledger TO service_role;
ALTER TABLE public.cashback_ledger ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own cashback" ON public.cashback_ledger FOR SELECT TO authenticated
  USING (auth.uid() = user_id);
