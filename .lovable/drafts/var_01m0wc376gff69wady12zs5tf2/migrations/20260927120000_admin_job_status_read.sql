-- A restrictive policy is additive and intersects the existing permissive
-- SELECT policy. Anonymous and non-admin readers cannot see operational jobs.
CREATE POLICY "Only admins may read bulk sync jobs"
ON public.bulk_sync_jobs AS RESTRICTIVE FOR SELECT TO public
USING (auth.uid() IS NOT NULL AND public.has_role(auth.uid(), 'admin'::public.app_role));

CREATE POLICY "Only admins may read warm cache jobs"
ON public.warm_cache_jobs AS RESTRICTIVE FOR SELECT TO public
USING (auth.uid() IS NOT NULL AND public.has_role(auth.uid(), 'admin'::public.app_role));
