-- 1. Keep only top-50 cities by population per country (cleanup oversized data).
WITH ranked AS (
  SELECT
    id,
    country_code,
    ROW_NUMBER() OVER (
      PARTITION BY country_code
      ORDER BY COALESCE(NULLIF(population, '')::bigint, 0) DESC, id ASC
    ) AS rn
  FROM public.geo_cities
)
DELETE FROM public.geo_cities gc
USING ranked r
WHERE gc.id = r.id
  AND r.rn > 50;

-- 2. Index for fast case-insensitive city autocomplete by country.
CREATE INDEX IF NOT EXISTS idx_geo_cities_country_name_lower
  ON public.geo_cities (country_code, lower(name));

-- 3. Index for population-based ordering inside a country (top cities first).
CREATE INDEX IF NOT EXISTS idx_geo_cities_country_population
  ON public.geo_cities (country_code, (COALESCE(NULLIF(population, '')::bigint, 0)) DESC);