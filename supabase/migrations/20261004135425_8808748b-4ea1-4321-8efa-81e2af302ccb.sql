CREATE OR REPLACE FUNCTION public.city_counts_by_country()
RETURNS TABLE(country_code text, cities bigint)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  RETURN QUERY
  SELECT gc.country_code, COUNT(*)::bigint
  FROM public.geo_cities gc
  GROUP BY gc.country_code;
END;
$$;

REVOKE ALL ON FUNCTION public.city_counts_by_country() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.city_counts_by_country() FROM anon;
GRANT EXECUTE ON FUNCTION public.city_counts_by_country() TO authenticated;
GRANT EXECUTE ON FUNCTION public.city_counts_by_country() TO service_role;