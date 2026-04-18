# Стоимость генерации одного плана

Документ описывает, **какие ресурсы тратятся** при создании плана путешествия в PlanVia, **откуда берутся данные**, и **сколько токенов** уходит у LLM в зависимости от длительности поездки.

---

## 1. Архитектура генерации (TL;DR)

```
User → ai-trip-planner (edge) ──► [1] DB cache (places table)
                              │     ├─ если хватает мест: AI не вызываем
                              │     └─ иначе → [2] OpenAI/DashScope
                              │
                              ├──► [3] Google Places API (geocode + details + photos)
                              │
                              ├──► [4] Wikimedia (фото, fallback)
                              │
                              └──► [5] Backup places store (повторное использование)
```

Места **никогда не генерируются AI как «тексты»** — AI возвращает только **названия и краткие описания**, а технические данные (координаты, фото, рейтинг, адрес, телефон, сайт) **строго берутся из Google Places API** и сохраняются в таблицу `places`.

---

## 2. Источники данных

| Данные | Источник | Где хранится |
|---|---|---|
| Названия мест, краткое описание, тип активности | **OpenAI GPT** (или DashScope как fallback) | `places.name`, `places.description`, `places.types` |
| Координаты (lat/lng) | **Google Places API** (Text Search → geocode) | `places.latitude`, `places.longitude` |
| Адрес, телефон, сайт, рейтинг, часы работы | **Google Places API** (Place Details) | `places.address`, `places.phone`, `places.website`, `places.rating`, `places.place_details` |
| Фото места | **Google Places Photos API** + **Wikimedia** (fallback) → загружаются в Supabase Storage (`images` bucket) | `places.photos[]` |
| Резервные кандидаты (для замены мест без фото) | Локальная таблица `backup_places` (накапливается со временем) | `backup_places` |
| Список топ-городов для warm-cache | Захардкожено в `_shared/topTouristCities.ts` (50 стран × N городов) | — |
| Гео-справочник (континенты/страны/регионы/города) | **Oxilor API** (синхронизация через `sync-geodata` / `bulk-sync-cities`) | `geo_continents`, `geo_countries`, `geo_regions`, `geo_cities` |
| Переводы планов и мест (EN/RU/ES) | **Lovable AI Gateway** (`translate-plan`) | `trip_plans.multilingual`, `places.multilingual` (jsonb) |

**Принцип**: AI запрещено выдумывать координаты, телефоны, сайты или генерировать изображения. AI отвечает только за **подбор и описание** мест.

---

## 3. Логика обогащения (enrichment cascade)

Для каждого места, которое предложил AI:

1. **DB lookup** — ищем в `places` по нормализованному имени + городу. Если уже есть с фото и координатами → используем.
2. **Backup lookup** — ищем в `backup_places` (раньше уже подгружали из Google для этой локации).
3. **Google Places Text Search** — `"<place name>, <city>, <country>"` → получаем `place_id`, `lat/lng`.
4. **Google Place Details** — по `place_id` дозагружаем адрес, телефон, сайт, рейтинг, фото-references.
5. **Google Photos API** — по фото-reference скачиваем картинку → грузим в Supabase Storage `images/`.
6. **Wikimedia fallback** — если у Google фото нет, пробуем Wikimedia Commons.
7. **Replacement** — если всё ещё нет фото, место **заменяется** на похожее из `backup_places` той же категории.
8. **Geocoding retry** — если координат нет, ставим `needs_geocoding=true`. Каждый час pg_cron триггерит `retry-geocode`.

Результат сохраняется в `places` + связь в `trip_plan_places (trip_plan_id, place_id, day_number, order_number)`.

---

## 4. Расход ресурсов на генерацию плана

### Базовые параметры

- **Модель по умолчанию**: OpenAI `gpt-4o-mini` (fallback: DashScope `qwen-plus`).
- **`max_tokens`**: **16 000** (см. `ai-trip-planner/index.ts:478` и `533`).
- **`temperature`**: 0.3, `response_format: json_object`.
- **Batch size**: **5 дней за один AI-вызов** (`BATCH_SIZE = 5`).
- **Мест в день**: 2–5 (`MIN_PLACES_PER_DAY = 2`, `MAX_PLACES_PER_DAY = 5`).

### Сколько AI-вызовов нужно

| Длительность плана | Дней | AI-батчей (по 5 дней) | AI-вызовов (с учётом cache-hit на batch 1) |
|---|---|---|---|
| Weekend | 2 | 1 | 0–1 |
| Week | 7 | 2 | 1–2 |
| Two weeks | 14 | 3 | 2–3 |
| Month | 30 | 6 | 5–6 |

**Cache hit на первом батче** (популярные города из warm-cache) → AI вообще не вызывается для первых 5 дней. Это даёт **~25–35 секунд** экономии и **~10–14k токенов** на запрос.

### Расход токенов (приблизительно, на один батч из 5 дней)

| Часть запроса | ~ токенов |
|---|---|
| System prompt (правила, формат, language clauses) | 600–900 |
| Location prompt clause (city/country/continent + radius) | 100–250 |
| Filters (activities, budget, travelStyle) | 50–100 |
| `existingPlaceNames` (для исключения дубликатов на batch 2+) | 50–500 (растёт линейно) |
| **Input total** | **~800–1 700** |
| **Output (5 дней × 2–5 мест × ~80 токенов на место + JSON-обёртка)** | **~2 500–4 500** |
| **Итого на 1 батч** | **~3 300–6 200 токенов** |

### Прогноз стоимости (gpt-4o-mini, $0.15 / $0.60 за 1M токенов input/output)

| План | AI-батчей | Токенов всего (input+output) | Стоимость AI | Google Places (запросов) | Время генерации |
|---|---|---|---|---|---|
| Weekend (2 дня) | 1 | ~3 500 | ~$0.0015 | 4–10 | 15–30 сек |
| Week (7 дней) | 2 | ~7 500 | ~$0.0035 | 14–35 | 35–70 сек |
| Two weeks (14 дней) | 3 | ~12 000 | ~$0.0055 | 28–70 | 70–120 сек |
| Month (30 дней) | 6 | ~25 000 | ~$0.012 | 60–150 | 150–250 сек |

> С warm-cache hit на первом батче для популярных городов AI-стоимость падает на **30–50%**, время — на **20–40 секунд**.

### Расход Google Places API

На каждое **новое** место (которого нет в DB):
- **1 Text Search** запрос (geocode по имени) — $0.032 за 1000
- **1 Place Details** запрос — $0.017 за 1000
- **1–3 Photos** запросов — $0.007 за 1000 за каждое

Среднее: **~$0.06 за 1000 новых мест** (запросов в Google делается тем меньше, чем больше DB cache).

### Прочие ресурсы

| Ресурс | Расход |
|---|---|
| Edge Function CPU time | 15–250 сек на план (см. таблицу выше) |
| Supabase DB writes | 1 `trip_plans` + N `places` (insert/upsert) + N `trip_plan_places` |
| Supabase Storage | 50–500 KB на каждое новое фото (WebP, лимит ~1600px) |
| Lovable AI Gateway (переводы) | ~500–2 000 токенов на план × 3 языка = ~1.5–6k токенов |

---

## 5. Оптимизации, которые уже работают

1. **DB cache-first batch** (`buildBatchFromCache`) — для популярных городов первые 5 дней собираются мгновенно из `places`, минуя AI и Google.
2. **Warm-cache джобы** — топ-50 туристических стран прогреваются заранее, ночью / по запросу из админки.
3. **`existingPlaceNames`** между батчами — гарантирует, что AI не предложит одно и то же место дважды.
4. **Backup places store** — заменители для мест без фото берутся из локального кэша.
5. **Photo migration в Supabase Storage** — внешние Google-ссылки заменяются на наши, чтобы не зависеть от срока жизни Google-photo-reference.
6. **Geocoding retry через pg_cron** — асинхронное восстановление координат вместо блокировки генерации.

---

## 6. Куда смотреть на проде

- Время и токены конкретной генерации: логи `ai-trip-planner` →
  https://supabase.com/dashboard/project/nuhiqahpbaqblcraazwn/functions/ai-trip-planner/logs
- Состояние warm-cache: `select status, total_plans, completed_count, failed_count, current_city, last_heartbeat from warm_cache_jobs order by submitted_at desc limit 10;`
- Количество кэшированных мест: `select count(*) from places where photos is not null and array_length(photos,1) > 0;`
