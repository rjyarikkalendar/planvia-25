CREATE TABLE public.mapbox_directions_cache (
  cache_key TEXT PRIMARY KEY,
  profile TEXT NOT NULL DEFAULT 'walking',
  from_lat DOUBLE PRECISION NOT NULL,
  from_lng DOUBLE PRECISION NOT NULL,
  to_lat DOUBLE PRECISION NOT NULL,
  to_lng DOUBLE PRECISION NOT NULL,
  distance_meters DOUBLE PRECISION NOT NULL,
  duration_seconds DOUBLE PRECISION NOT NULL,
  geometry JSONB NOT NULL,
  hit_count INTEGER NOT NULL DEFAULT 1,
  last_hit_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '180 days'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

GRANT SELECT ON public.mapbox_directions_cache TO anon, authenticated;
GRANT ALL ON public.mapbox_directions_cache TO service_role;

ALTER TABLE public.mapbox_directions_cache ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public can read directions cache"
  ON public.mapbox_directions_cache FOR SELECT
  USING (true);

CREATE POLICY "Service role manages directions cache"
  ON public.mapbox_directions_cache FOR ALL
  USING (auth.role() = 'service_role')
  WITH CHECK (auth.role() = 'service_role');

CREATE INDEX idx_mapbox_directions_cache_expires_at
  ON public.mapbox_directions_cache (expires_at);