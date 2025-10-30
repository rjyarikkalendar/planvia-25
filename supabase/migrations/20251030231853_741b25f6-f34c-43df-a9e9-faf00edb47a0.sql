-- Add multilingual support to geo tables
ALTER TABLE geo_continents ADD COLUMN IF NOT EXISTS multilingual jsonb DEFAULT '{}'::jsonb;
ALTER TABLE geo_countries ADD COLUMN IF NOT EXISTS multilingual jsonb DEFAULT '{}'::jsonb;
ALTER TABLE geo_regions ADD COLUMN IF NOT EXISTS multilingual jsonb DEFAULT '{}'::jsonb;
ALTER TABLE geo_cities ADD COLUMN IF NOT EXISTS multilingual jsonb DEFAULT '{}'::jsonb;

-- Add indexes for better performance on multilingual queries
CREATE INDEX IF NOT EXISTS idx_geo_continents_multilingual ON geo_continents USING gin(multilingual);
CREATE INDEX IF NOT EXISTS idx_geo_countries_multilingual ON geo_countries USING gin(multilingual);
CREATE INDEX IF NOT EXISTS idx_geo_regions_multilingual ON geo_regions USING gin(multilingual);
CREATE INDEX IF NOT EXISTS idx_geo_cities_multilingual ON geo_cities USING gin(multilingual);

COMMENT ON COLUMN geo_continents.multilingual IS 'Multilingual names: {"en": "Europe", "ru": "Европа", "zh": "欧洲"}';
COMMENT ON COLUMN geo_countries.multilingual IS 'Multilingual names: {"en": "France", "ru": "Франция", "zh": "法国"}';
COMMENT ON COLUMN geo_regions.multilingual IS 'Multilingual names: {"en": "Provence", "ru": "Прованс", "zh": "普罗旺斯"}';
COMMENT ON COLUMN geo_cities.multilingual IS 'Multilingual names: {"en": "Paris", "ru": "Париж", "zh": "巴黎"}';