
-- Tighten write access on reference / cache / banners tables to admin or service_role.

-- 1) banners: only admin can mutate
DO $$ BEGIN
  EXECUTE 'DROP POLICY IF EXISTS "Authenticated can insert banners" ON public.banners';
  EXECUTE 'DROP POLICY IF EXISTS "Authenticated can update banners" ON public.banners';
  EXECUTE 'DROP POLICY IF EXISTS "Authenticated can delete banners" ON public.banners';
  EXECUTE 'DROP POLICY IF EXISTS "Anyone can insert banners" ON public.banners';
  EXECUTE 'DROP POLICY IF EXISTS "Anyone can update banners" ON public.banners';
  EXECUTE 'DROP POLICY IF EXISTS "Anyone can delete banners" ON public.banners';
EXCEPTION WHEN undefined_table THEN NULL; END $$;

DO $$ BEGIN
  IF to_regclass('public.banners') IS NOT NULL THEN
    EXECUTE 'CREATE POLICY "Admins manage banners" ON public.banners FOR ALL TO authenticated USING (public.has_role(auth.uid(), ''admin'')) WITH CHECK (public.has_role(auth.uid(), ''admin''))';
  END IF;
END $$;

-- 2) places / backup_places / google_places_cache — admin/service only writes
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['places','backup_places','google_places_cache','geo_cities','geo_countries','geo_continents','geo_regions'] LOOP
    IF to_regclass('public.'||t) IS NOT NULL THEN
      EXECUTE format('DROP POLICY IF EXISTS "Authenticated can insert %1$s" ON public.%1$I', t);
      EXECUTE format('DROP POLICY IF EXISTS "Authenticated can update %1$s" ON public.%1$I', t);
      EXECUTE format('DROP POLICY IF EXISTS "Authenticated can delete %1$s" ON public.%1$I', t);
      EXECUTE format('DROP POLICY IF EXISTS "Anyone can insert %1$s" ON public.%1$I', t);
      EXECUTE format('DROP POLICY IF EXISTS "Anyone can update %1$s" ON public.%1$I', t);
      EXECUTE format('CREATE POLICY "Admins write %1$s" ON public.%1$I FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), ''admin''))', t);
      EXECUTE format('CREATE POLICY "Admins update %1$s" ON public.%1$I FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), ''admin'')) WITH CHECK (public.has_role(auth.uid(), ''admin''))', t);
      EXECUTE format('CREATE POLICY "Admins delete %1$s" ON public.%1$I FOR DELETE TO authenticated USING (public.has_role(auth.uid(), ''admin''))', t);
    END IF;
  END LOOP;
END $$;

-- 3) storage.objects — lock down the public 'images' bucket
DO $$ BEGIN
  EXECUTE 'DROP POLICY IF EXISTS "Public read images" ON storage.objects';
  EXECUTE 'DROP POLICY IF EXISTS "Admins write images" ON storage.objects';
  EXECUTE 'DROP POLICY IF EXISTS "Admins update images" ON storage.objects';
  EXECUTE 'DROP POLICY IF EXISTS "Admins delete images" ON storage.objects';
EXCEPTION WHEN undefined_table THEN NULL; END $$;

CREATE POLICY "Public read images"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'images');

CREATE POLICY "Admins write images"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'images' AND public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins update images"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'images' AND public.has_role(auth.uid(), 'admin'))
  WITH CHECK (bucket_id = 'images' AND public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins delete images"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'images' AND public.has_role(auth.uid(), 'admin'));
