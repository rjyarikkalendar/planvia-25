CREATE TABLE public.backup_places (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  google_place_id TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  address TEXT,
  latitude NUMERIC,
  longitude NUMERIC,
  city TEXT,
  country TEXT,
  country_code TEXT,
  types TEXT[],
  rating NUMERIC,
  photos TEXT[],
  place_details JSONB,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX idx_backup_places_city ON public.backup_places(country_code, city);
CREATE INDEX idx_backup_places_types ON public.backup_places USING GIN(types);

ALTER TABLE public.backup_places ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Backup places are viewable by everyone"
  ON public.backup_places FOR SELECT
  USING (true);

CREATE POLICY "Backup places can be inserted by authenticated"
  ON public.backup_places FOR INSERT
  WITH CHECK (auth.role() = 'authenticated');

CREATE POLICY "Backup places can be updated by authenticated"
  ON public.backup_places FOR UPDATE
  USING (auth.role() = 'authenticated');

CREATE TRIGGER update_backup_places_updated_at
  BEFORE UPDATE ON public.backup_places
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();