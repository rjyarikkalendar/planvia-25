ALTER TYPE public.object_type ADD VALUE IF NOT EXISTS 'partner';
ALTER TABLE public.banners ALTER COLUMN object_id DROP NOT NULL;
ALTER TABLE public.banners ADD COLUMN IF NOT EXISTS link_url text;