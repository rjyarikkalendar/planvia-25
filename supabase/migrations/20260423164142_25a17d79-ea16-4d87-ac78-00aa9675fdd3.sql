ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS email_verified boolean NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS email_verification_code text,
ADD COLUMN IF NOT EXISTS email_verification_expires_at timestamp with time zone,
ADD COLUMN IF NOT EXISTS email_verified_at timestamp with time zone;

CREATE INDEX IF NOT EXISTS idx_profiles_email_verification_expires_at
ON public.profiles (email_verification_expires_at);
