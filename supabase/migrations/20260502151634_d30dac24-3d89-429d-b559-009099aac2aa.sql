-- Popularity flags and aliases on geo tables
ALTER TABLE public.geo_cities
  ADD COLUMN IF NOT EXISTS is_popular boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS popularity_rank int,
  ADD COLUMN IF NOT EXISTS aliases text[] NOT NULL DEFAULT '{}';

ALTER TABLE public.geo_countries
  ADD COLUMN IF NOT EXISTS is_popular boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS popularity_rank int,
  ADD COLUMN IF NOT EXISTS aliases text[] NOT NULL DEFAULT '{}';

CREATE INDEX IF NOT EXISTS idx_geo_cities_popular
  ON public.geo_cities (is_popular, popularity_rank)
  WHERE is_popular = true;

CREATE INDEX IF NOT EXISTS idx_geo_countries_popular
  ON public.geo_countries (is_popular, popularity_rank)
  WHERE is_popular = true;

-- Country budget tiers
CREATE TABLE IF NOT EXISTS public.geo_country_budget (
  country_code text PRIMARY KEY,
  currency text NOT NULL DEFAULT 'USD',
  budget_min int NOT NULL,
  budget_mid int NOT NULL,
  budget_max int NOT NULL,
  source text NOT NULL DEFAULT 'manual',
  notes text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.geo_country_budget ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Country budgets are viewable by everyone"
  ON public.geo_country_budget
  FOR SELECT
  USING (true);

CREATE TRIGGER update_geo_country_budget_updated_at
  BEFORE UPDATE ON public.geo_country_budget
  FOR EACH ROW
  EXECUTE FUNCTION public.update_geo_updated_at();