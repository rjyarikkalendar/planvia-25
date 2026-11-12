-- backup_places: server-only pool; remove broad rules, keep admin access
DROP POLICY IF EXISTS "Backup places are viewable by everyone" ON public.backup_places;
DROP POLICY IF EXISTS "Backup places can be inserted by authenticated" ON public.backup_places;
DROP POLICY IF EXISTS "Backup places can be updated by authenticated" ON public.backup_places;
CREATE POLICY "Admins read backup_places" ON public.backup_places
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'::app_role));

-- google_places_cache: server-only cache; remove broad rules, keep admin access
DROP POLICY IF EXISTS "google_places_cache readable by everyone" ON public.google_places_cache;
DROP POLICY IF EXISTS "google_places_cache writable by authenticated" ON public.google_places_cache;
DROP POLICY IF EXISTS "google_places_cache updatable by authenticated" ON public.google_places_cache;
CREATE POLICY "Admins read google_places_cache" ON public.google_places_cache
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'::app_role));

-- mapbox_directions_cache: server-only cache; only admins may read directly
DROP POLICY IF EXISTS "Public can read directions cache" ON public.mapbox_directions_cache;
CREATE POLICY "Admins read directions cache" ON public.mapbox_directions_cache
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'::app_role));