REVOKE EXECUTE ON FUNCTION public.get_app_limit(text, int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_app_limit(text, int) TO service_role;