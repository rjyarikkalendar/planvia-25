# Оптимизация Google API запросов

## Замер по плану 8c5d4bcc (Москва, 7 дней, 2026-05-02)

В БД создано всего **4 новых места** (Beluga, Sixty, Chistye prudy, Kitay-Gorod) + ~3 enrich-обновлений старых. Но логи `ai-trip-planner` за этот же период показывают **минимум 30+ "city mismatch rejected"** записей по AI-backup-кандидатам (Zaryadye, Patriarshy Ponds, Sparrow Hills, VDNKh, Tretyakov, и т.д., каждый отклонялся **по 4 раза** — Day 6 пытался заполниться 4 раза подряд).

Грубая оценка фактических Google-вызовов на этот план:


| Источник                                                         | Вызовов    | Тип                         |
| ---------------------------------------------------------------- | ---------- | --------------------------- |
| Валидация AI-backup кандидатов (Day 6, 4 ретрая × ~5 кандидатов) | ~20–25     | findplacefromtext + details |
| Enrich 4 новых мест (find + details ×3 языка + photo ×3)         | ~28        | find + details + photo      |
| Re-enrich старых мест с external photos (Cafe Pushkin merge)     | ~7         | find + details + photo      |
| Cover photos / city photos                                       | ~3         | find + details + photo      |
| **Итого**                                                        | **~60–70** | &nbsp;                      |


Цель: **≤20 на план** в популярном городе, **≤80** на полностью новый город (вместо 175+).

---

## Корневые причины перерасхода

1. **Мультиязычный Place Details ×3.** Для каждого нового места дергаем `place/details` 3 раза (en/ru/es) — даёт **×3 к самой дорогой части** (Place Details = $17/1000). Решение: один вызов на en + перевод через Lovable AI Gateway.
2. **Валидация backup-кандидатов через Google.** В `ai-trip-planner` при отбраковке "city mismatch" каждый AI-предложенный backup проходит `findplacefromtext + place/details` (через `locationValidator.fetchPlaceDetails`). Москва: 5 кандидатов × 4 ретрая Day 6 = **20+ платных вызовов**, и все отклонены ложно (адреса вида "Krymsky Val, Moskva, Russia" воспринимаются как "не Moscow"). Решение: (a) починить city-match (короткое имя `locality`/`administrative_area_level_2`, транслит "Moskva"↔"Moscow"), (b) валидировать только координатами через cityCenter+radius без Google-вызова, (c) лимит 2 кандидата/день и не повторять отклонённые между ретраями.
3. **Re-enrich мест с external photo URLs.** Любое место, у которого хоть одна фотография не в Storage, гоняется через полный enrich заново (find + details ×3 + 3 photo). Это давно сделано для миграции старых данных, но сейчас триггерится постоянно. Решение: чинить только фото — `place/photo` напрямую по сохранённой `place_details.photos[].photo_reference`, без повторного find/details.
4. **Кэш в памяти процесса.** `detailsCache` в `locationValidator.ts` — Map в памяти, живёт только в одном инстансе функции. Между ретраями Day 6 (новые AI-вызовы) кэш сохраняется, но между разными планами/инстансами — нет. Решение: persistent кэш в таблице `google_places_cache` (place_id → details, TTL 90 дней).
5. **Бессмысленный поиск при наличии `google_place_id`.** В `enrich-places` при `needsPhotoFix` мы всё равно делаем search + details. Если `google_place_id` уже есть, можно сразу идти в `details` (только photos field).
6. **Photo download ×3 на место.** Сейчас всегда тащим 3 фото. Решение: 2 фото для не-якорных мест (рестораны, кафе), 3 — только для главных достопримечательностей. Экономия 33% photo-вызовов.

---

## План оптимизации

### Этап 1 — самое крупное (×2.5 экономии)

**1.1. Убрать мультиязычные Place Details.**

- В `ai-trip-planner/index.ts` (`enrichSinglePlace`, стр. 1609–1633) и `enrich-places/index.ts` (стр. 238–249): дергать Google details только на `en`.
- Перевод `name`/`address`/`description` для `ru`/`es` делать через Lovable AI Gateway batch-функцией (уже используется в `translate-plan`). Один LLM-вызов на 10 мест × 2 языка вместо 20 платных Google-вызовов.
- Экономия: **−66% Place Details** = ~$11/1000 мест.

**1.2. Чинить city-match вместо Google-валидации backup-ов.**

- В `_shared/locationValidator.ts`:
  - При сравнении города нормализовать: `Moskva` ↔ `Moscow`, `Sankt-Peterburg` ↔ `Saint Petersburg`, и т.д. через Intl.DisplayNames + ручной список транслитов RU↔EN.
  - Принимать совпадение по `address_components.locality.short_name` ИЛИ по координатам (haversine ≤ radius от cityCenter).
  - Если уже есть `lat/lng` от AI-кандидата — валидировать **только координатами**, без Google-вызова.
- В `ai-trip-planner` `validate*`: ограничить 2 backup-кандидата/день, дедуплицировать отклонённых между ретраями fill-day.
- Экономия: **−15–25 вызовов на проблемный план**.

### Этап 2 — структурные (ещё ×1.3)

**2.1. Persistent Google cache.**

- Новая таблица `google_places_cache (google_place_id PK, details jsonb, photos jsonb, fetched_at)`, TTL 180 дней.
- `fetchPlaceDetails` в `locationValidator.ts` и enrich-функциях читает из неё перед Google-вызовом.
- Покрывает: повторные генерации в один город, валидацию популярных backup-ов между планами, warm-cache джобы.

**2.2. Photo-only refresh для re-enrich.**

- Если у места уже есть `google_place_id` и `place_details.photos[].photo_reference`, при обновлении фото идти сразу в `place/photo` (бесплатный CDN-redirect не считается; сам endpoint ~$7/1000 но без `details`-вызова).
- Удалить полный re-enrich в `ai-trip-planner` ветке `hasExternalPhotos` (стр. 1571) — только photos.

**2.3. Skip-search при наличии `google_place_id`.**

- В `enrich-places` (стр. 168) и `add-places-to-day` (стр. 502): если `google_place_id` есть и не помечен как невалидный — пропускать `findplacefromtext`, идти сразу в `details`.

### Этап 3 — снижение объёма (ещё ×1.2)

**3.1. 2 фото для ресторанов/баров/кафе** вместо 3 (типы `restaurant`, `cafe`, `bar`, `bakery`, `meal_takeaway`).

**3.2. Дедупликация photo-references.** Хранить в `places.place_details.photos[].photo_reference` и не перезагружать при последующих enrich, если ref не изменился.

**3.3. Auth-guard на `warm-cache-plans`.** Только `admin` (через `has_role`). Уже отдельная задача — упомянуто в [warm-cache analysis](mem://architecture/place-data-ingestion). Без этого джоб может случайно стартовать с UI и сжечь $50+ за час.

---

## Технические детали

### Файлы под правки


| Файл                                              | Что меняется                                                                                                                         |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `supabase/functions/_shared/locationValidator.ts` | Транслит-нормализация городов, persistent cache, валидация по координатам без Google                                                 |
| `supabase/functions/ai-trip-planner/index.ts`     | Убрать ru/es details (стр. 1609–1633), batch-перевод через Lovable AI, лимит backup-кандидатов, дедуп rejected, photo-only re-enrich |
| `supabase/functions/enrich-places/index.ts`       | Убрать ru/es details (стр. 238–249), skip-search при `google_place_id`, photo-only при `needsPhotoFix`                               |
| `supabase/functions/add-places-to-day/index.ts`   | Та же логика skip-search и en-only details                                                                                           |
| `supabase/functions/add-attractions/index.ts`     | en-only details + AI-перевод                                                                                                         |
| `supabase/functions/warm-cache-plans/index.ts`    | Auth-guard `has_role('admin')`                                                                                                       |
| Миграция                                          | Таблица `google_places_cache`, RLS service-role-only                                                                                 |
| `supabase/functions/translate-plan/index.ts`      | Расширить — принимать сырые en поля и возвращать ru/es (уже умеет, проверить API)                                                    |


### Замеры до/после

Добавить в каждую функцию счётчик `googleCallsCount` и логировать в конце генерации `[google-cost] plan=<id> calls=<N> breakdown={find:X,details:Y,photo:Z}` — тогда дальнейшая регрессия ловится по логам.

### Прогноз


| Сценарий                             | Сейчас | После  | Экономия |
| ------------------------------------ | ------ | ------ | -------- |
| План в новом городе (10 новых мест)  | ~175   | ~55    | −69%     |
| План в популярном городе (2–4 новых) | ~60–70 | ~12–18 | −75%     |
| Warm-cache 1 город × 7 дней          | ~120   | ~35    | −71%     |
| Добавление 1 места в день            | ~6     | ~2     | −67%     |


Целевой минимум **×3 экономии** достигается уже после Этапа 1 (~70% экономии). Этапы 2–3 добавляют запас и устойчивость.

### Риски

- **Качество переводов через LLM** vs Google native. Митигация: для `name` сохранять оригинал en + транслит, переводить только `description` и человеко-читаемый `address` (фактически адрес в UI всегда показываем оригинальный).
- **Cache stale photos.** Google `photo_reference` иногда протухает. TTL 90 дней + fallback на свежий `details` при 404 от photo endpoint.
- **City-match false positives.** После нормализации валидация может пропустить пригороды. Доп. защита: всегда координатный гард `haversineKm ≤ radiusKm`.

### Что вне scope

- Перенос на Google Places API **(New)** — там Field Masks и более тонкая тарификация, но это отдельная большая миграция.
- Sharing photo-references между местами с одинаковым `google_place_id` (уже частично есть через дедуп при insert).

---

После апрува: Этап 1 (1.1 + 1.2) — основная экономия, проверим на новом плане в Москву и сравним по логам `[google-cost]`. Если эффект подтвердится (×3+), идём в Этап 2.