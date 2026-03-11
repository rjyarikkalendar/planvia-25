
-- Add TEMPORARY to the access enum
ALTER TYPE public.access ADD VALUE IF NOT EXISTS 'TEMPORARY';

-- Add user_id and expires_at columns to trip_plans
ALTER TABLE public.trip_plans 
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMP WITH TIME ZONE;

-- Set default access to ALL for existing plans
UPDATE public.trip_plans SET access = 'ALL' WHERE access IS NULL;
