CREATE TABLE IF NOT EXISTS public.bulk_sync_jobs (
  id text PRIMARY KEY,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  done boolean NOT NULL DEFAULT false,
  total integer NOT NULL DEFAULT 0,
  countries jsonb NOT NULL DEFAULT '[]'::jsonb,
  current_country text,
  language text DEFAULT 'en',
  max_cities integer DEFAULT 50,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_bulk_sync_jobs_started_at ON public.bulk_sync_jobs (started_at DESC);
CREATE INDEX IF NOT EXISTS idx_bulk_sync_jobs_done ON public.bulk_sync_jobs (done, started_at DESC);

ALTER TABLE public.bulk_sync_jobs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "bulk_sync_jobs readable by everyone"
  ON public.bulk_sync_jobs FOR SELECT
  USING (true);