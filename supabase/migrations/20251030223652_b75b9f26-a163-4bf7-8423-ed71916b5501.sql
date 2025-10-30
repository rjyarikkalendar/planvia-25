-- Создание таблицы континентов
CREATE TABLE IF NOT EXISTS public.geo_continents (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,
  latitude NUMERIC,
  longitude NUMERIC,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Создание таблицы стран
CREATE TABLE IF NOT EXISTS public.geo_countries (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,
  continent_code TEXT NOT NULL,
  latitude NUMERIC,
  longitude NUMERIC,
  population TEXT,
  timezone TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT fk_continent FOREIGN KEY (continent_code) REFERENCES public.geo_continents(code) ON DELETE CASCADE
);

-- Создание таблицы регионов (division1)
CREATE TABLE IF NOT EXISTS public.geo_regions (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  country_code TEXT NOT NULL,
  latitude NUMERIC,
  longitude NUMERIC,
  population TEXT,
  timezone TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT fk_country FOREIGN KEY (country_code) REFERENCES public.geo_countries(code) ON DELETE CASCADE,
  UNIQUE(country_code, code)
);

-- Создание таблицы городов
CREATE TABLE IF NOT EXISTS public.geo_cities (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  country_code TEXT NOT NULL,
  division1_code TEXT,
  latitude NUMERIC,
  longitude NUMERIC,
  population TEXT,
  timezone TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT fk_country_city FOREIGN KEY (country_code) REFERENCES public.geo_countries(code) ON DELETE CASCADE
);

-- Создание индексов для быстрого поиска
CREATE INDEX IF NOT EXISTS idx_countries_continent ON public.geo_countries(continent_code);
CREATE INDEX IF NOT EXISTS idx_regions_country ON public.geo_regions(country_code);
CREATE INDEX IF NOT EXISTS idx_cities_country ON public.geo_cities(country_code);
CREATE INDEX IF NOT EXISTS idx_cities_division1 ON public.geo_cities(division1_code);

-- Включение RLS
ALTER TABLE public.geo_continents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.geo_countries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.geo_regions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.geo_cities ENABLE ROW LEVEL SECURITY;

-- Политики для чтения (доступно всем)
CREATE POLICY "Continents are viewable by everyone" ON public.geo_continents FOR SELECT USING (true);
CREATE POLICY "Countries are viewable by everyone" ON public.geo_countries FOR SELECT USING (true);
CREATE POLICY "Regions are viewable by everyone" ON public.geo_regions FOR SELECT USING (true);
CREATE POLICY "Cities are viewable by everyone" ON public.geo_cities FOR SELECT USING (true);

-- Политики для записи (только аутентифицированные пользователи)
CREATE POLICY "Continents can be inserted by authenticated" ON public.geo_continents FOR INSERT WITH CHECK (auth.role() = 'authenticated');
CREATE POLICY "Countries can be inserted by authenticated" ON public.geo_countries FOR INSERT WITH CHECK (auth.role() = 'authenticated');
CREATE POLICY "Regions can be inserted by authenticated" ON public.geo_regions FOR INSERT WITH CHECK (auth.role() = 'authenticated');
CREATE POLICY "Cities can be inserted by authenticated" ON public.geo_cities FOR INSERT WITH CHECK (auth.role() = 'authenticated');

-- Триггеры для автоматического обновления updated_at
CREATE OR REPLACE FUNCTION update_geo_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_continents_updated_at BEFORE UPDATE ON public.geo_continents FOR EACH ROW EXECUTE FUNCTION update_geo_updated_at();
CREATE TRIGGER update_countries_updated_at BEFORE UPDATE ON public.geo_countries FOR EACH ROW EXECUTE FUNCTION update_geo_updated_at();
CREATE TRIGGER update_regions_updated_at BEFORE UPDATE ON public.geo_regions FOR EACH ROW EXECUTE FUNCTION update_geo_updated_at();
CREATE TRIGGER update_cities_updated_at BEFORE UPDATE ON public.geo_cities FOR EACH ROW EXECUTE FUNCTION update_geo_updated_at();