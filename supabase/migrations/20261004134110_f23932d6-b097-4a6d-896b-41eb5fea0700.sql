CREATE OR REPLACE FUNCTION public.city_counts_by_country()
RETURNS TABLE(country_code text, cities bigint)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT country_code, COUNT(*)::bigint
  FROM public.geo_cities
  GROUP BY country_code
$$;

REVOKE ALL ON FUNCTION public.city_counts_by_country() FROM anon;
GRANT EXECUTE ON FUNCTION public.city_counts_by_country() TO authenticated;
GRANT EXECUTE ON FUNCTION public.city_counts_by_country() TO service_role;