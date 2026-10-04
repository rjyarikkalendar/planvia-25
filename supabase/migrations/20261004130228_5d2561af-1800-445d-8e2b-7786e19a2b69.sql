CREATE TABLE public.app_promo_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type text NOT NULL CHECK (event_type IN ('impression','click','dismiss')),
  page_path text,
  platform text,
  language text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT INSERT ON public.app_promo_events TO anon, authenticated;
GRANT SELECT ON public.app_promo_events TO authenticated;
GRANT ALL ON public.app_promo_events TO service_role;
ALTER TABLE public.app_promo_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can log promo events" ON public.app_promo_events FOR INSERT TO anon, authenticated
  WITH CHECK (event_type IN ('impression','click','dismiss') AND coalesce(length(page_path),0) <= 300 AND coalesce(length(platform),0) <= 20 AND coalesce(length(language),0) <= 5);
CREATE POLICY "Admins can read promo events" ON public.app_promo_events FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
CREATE INDEX app_promo_events_created_idx ON public.app_promo_events (created_at DESC);