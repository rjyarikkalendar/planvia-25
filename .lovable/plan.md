
## Цель
Снизить расход SerpAPI на бэкфил ~1000 оставшихся мест с текущих ~3 запросов/место до 1–2, а на повторных прогонах — до 0 для уже виденных мест.

## Изменения

### 1. Пропуск шага `details` когда search уже всё дал
Файл: `supabase/functions/_shared/placeEnrichment.ts` + `backfill-places/index.ts`

`serpSearchPlace` уже возвращает `name/address/gps_coordinates/rating/phone/website/types/thumbnail/data_id`. Единственное, чего нет — `editorial_summary`.

- Расширить `FindResult` из `resolvePlaceId`, чтобы возвращать весь `SerpPlace`, не только `{place_id, data_id, thumbnail}`.
- В `backfill-places/enrichOne`: если search уже вернул координаты — **не звать `resolvePlaceDetails`**, собрать «google-shaped» объект прямо из search-результата. Описание оставить пустым (его всё равно потом заполняет `translate-plan` или Wikipedia).
- Fallback на details оставить только для случая «search вернул place_id, но без координат» (редкий edge case google_maps без gps).

Экономия: **−1 запрос на каждое место = −33%**.

### 2. Умный выбор источника фото
Файл: `supabase/functions/_shared/placeEnrichment.ts` (`resolvePhotoUrls`)

Сейчас photos-запрос делается всегда, если есть `dataId`. Изменить:
- Если `limit === 1` **и** есть `thumbnail` → сразу вернуть `[thumbnail]`, без похода в `serpPlacePhotos`.
- Если `limit ≥ 2` → как сейчас, идём в `serpPlacePhotos`.

Экономия: для типов с `maxPhotosForTypes === 1` (по `photoLimits.ts` это большинство «утилитарных» POI) — **ещё −1 запрос**. Итого для таких мест: **1 запрос/место вместо 3**.

### 3. Кэш search-результатов в `google_places_cache`
Файл: `supabase/functions/_shared/placesCache.ts` + `placeEnrichment.ts`

Таблица `google_places_cache` уже есть. Добавить в неё запись типа `search:<normalized_query>` → полный `SerpPlace` JSON.

- В `resolvePlaceId`: перед вызовом `serpSearchPlace` посмотреть в кэш по ключу `search:${normalize(query)}` (lower, trim, collapse spaces). Cache hit → **0 запросов**.
- После успешного search — записать в кэш.
- TTL: без TTL (места стабильны), но добавить `updated_at` для будущей ротации.

Экономия: **дубликаты и повторные прогоны бэкфила — 0 запросов**. Особенно ценно т.к. в БД много одинаковых мест с разными UUID (Эйфелева башня в 15 планах).

### 4. (Опционально) Кэш галереи по `data_id`
Файл: `placesCache.ts`

Ключ `photos:<data_id>` → массив URL. Тот же смысл, что и (3), но для photos-эндпоинта. Делаем если после (1)+(2)+(3) расход всё ещё высокий.

## Что НЕ трогаем
- Загрузка самих картинок с CDN Google → Supabase Storage. Это не SerpAPI-трафик.
- Google Directions/Static Maps — они и так на Google.
- Логика `enrich-places`, `ai-trip-planner`, `add-places-to-day` — но `_shared/placeEnrichment.ts` они используют, так что экономия автоматически распространится на них.
- Никаких схема-миграций не требуется — `google_places_cache` уже подходит.

## Ожидаемый эффект
- Бэкфил оставшихся ~1000 мест: **~1500–2000 запросов вместо ~3000** (−33–50%) на первом прогоне.
- При повторных прогонах / новых планах с популярными местами: **близко к 0** дополнительных запросов.

## Проверка после внедрения
- Добавить в JSON-ответ `backfill-places` счётчики: `serpapi_calls: { search, details, photos, cache_hits }`.
- Сделать пилот на 10 местах, свериться с дашбордом SerpAPI.
