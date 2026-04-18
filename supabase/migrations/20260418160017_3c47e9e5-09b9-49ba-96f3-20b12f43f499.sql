-- Persistent tracking for warm-cache jobs (admin bulk plan generation)
CREATE TABLE public.warm_cache_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- request meta
  mode text NOT NULL,                       -- 'top-tourist' | 'top-tourist-1' | 'custom'
  days_per_plan integer NOT NULL DEFAULT 7,
  total_plans integer NOT NULL,             -- how many cities we asked to generate
  cities jsonb NOT NULL DEFAULT '[]'::jsonb,-- [{countryCode, city, country}]
  -- progress (mutated as cities finish)
  completed jsonb NOT NULL DEFAULT '[]'::jsonb, -- [{city, countryCode, planId, status, finishedAt, error}]
  completed_count integer NOT NULL DEFAULT 0,
  failed_count integer NOT NULL DEFAULT 0,
  -- lifecycle
  status text NOT NULL DEFAULT 'queued',    -- queued | running | done | failed
  current_city text,
  requested_by uuid,                        -- nullable, admin user id if any
  filters jsonb,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  finished_at timestamptz,
  last_heartbeat timestamptz NOT NULL DEFAULT now(),
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_warm_cache_jobs_status ON public.warm_cache_jobs(status);
CREATE INDEX idx_warm_cache_jobs_submitted_at ON public.warm_cache_jobs(submitted_at DESC);

ALTER TABLE public.warm_cache_jobs ENABLE ROW LEVEL SECURITY;

-- Anyone (incl. anon admin UI) can read job progress
CREATE POLICY "warm_cache_jobs readable by everyone"
  ON public.warm_cache_jobs FOR SELECT USING (true);

-- Inserts/updates only via service role (edge function). No client policies for write.

-- updated_at trigger
CREATE TRIGGER update_warm_cache_jobs_updated_at
  BEFORE UPDATE ON public.warm_cache_jobs
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Realtime
ALTER TABLE public.warm_cache_jobs REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.warm_cache_jobs;