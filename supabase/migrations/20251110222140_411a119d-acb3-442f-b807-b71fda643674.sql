-- Create enum for object types
CREATE TYPE object_type AS ENUM ('plan', 'sellers', 'hotel', 'event');

-- Create banners table
CREATE TABLE public.banners (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  type TEXT NOT NULL DEFAULT 'own',
  object_type object_type NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  button TEXT,
  index INTEGER NOT NULL,
  image TEXT NOT NULL,
  object_id UUID NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable Row Level Security
ALTER TABLE public.banners ENABLE ROW LEVEL SECURITY;

-- Create policies for banners
CREATE POLICY "Banners are viewable by everyone" 
ON public.banners 
FOR SELECT 
USING (true);

CREATE POLICY "Banners can be inserted by authenticated users" 
ON public.banners 
FOR INSERT 
WITH CHECK (auth.role() = 'authenticated');

CREATE POLICY "Banners can be updated by authenticated users" 
ON public.banners 
FOR UPDATE 
USING (auth.role() = 'authenticated');

CREATE POLICY "Banners can be deleted by authenticated users" 
ON public.banners 
FOR DELETE 
USING (auth.role() = 'authenticated');

-- Create trigger for automatic timestamp updates
CREATE TRIGGER update_banners_updated_at
BEFORE UPDATE ON public.banners
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Create index for faster queries
CREATE INDEX idx_banners_object_type ON public.banners(object_type);
CREATE INDEX idx_banners_index ON public.banners(index);