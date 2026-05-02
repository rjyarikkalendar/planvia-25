-- Increase google_places_cache TTL to 135 days
ALTER TABLE public.google_places_cache
  ALTER COLUMN expires_at SET DEFAULT (now() + interval '135 days');

-- Extend existing rows
UPDATE public.google_places_cache
   SET expires_at = fetched_at + interval '135 days';

-- Strip photos array from cached JSON (we serve photos from our own storage)
UPDATE public.google_places_cache
   SET data = data - 'photos'
 WHERE data ? 'photos';