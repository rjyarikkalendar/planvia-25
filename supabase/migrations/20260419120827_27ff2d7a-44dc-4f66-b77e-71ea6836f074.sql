-- Strip "N days in ", "N Days in ", "Trip to " prefixes from plan names and multilingual variants

UPDATE public.trip_plans
SET name = TRIM(regexp_replace(
  name,
  '^(\d+\s+days?\s+in\s+|Trip\s+to\s+|Поездка\s+в\s+|\d+\s+дн(ей|я|ь)\s+в\s+|Viaje\s+a\s+|\d+\s+d[ií]as?\s+en\s+)\s*',
  '',
  'i'
))
WHERE name ~* '^(\d+\s+days?\s+in\s+|Trip\s+to\s+|Поездка\s+в\s+|\d+\s+дн(ей|я|ь)\s+в\s+|Viaje\s+a\s+|\d+\s+d[ií]as?\s+en\s+)';

-- Strip same prefixes from each language inside multilingual jsonb
UPDATE public.trip_plans tp
SET multilingual = (
  SELECT jsonb_object_agg(
    lang,
    CASE
      WHEN data ? 'name' THEN
        jsonb_set(
          data,
          '{name}',
          to_jsonb(TRIM(regexp_replace(
            data->>'name',
            '^(\d+\s+days?\s+in\s+|Trip\s+to\s+|Поездка\s+в\s+|\d+\s+дн(ей|я|ь)\s+в\s+|Viaje\s+a\s+|\d+\s+d[ií]as?\s+en\s+)\s*',
            '',
            'i'
          )))
        )
      ELSE data
    END
  )
  FROM jsonb_each(tp.multilingual) AS t(lang, data)
)
WHERE multilingual IS NOT NULL AND jsonb_typeof(multilingual) = 'object';