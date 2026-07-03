## Диагноз

Проверил план `c8e27dea` (Sydney, 7 дней), логи и данные в БД. Переводы (RU/ES/EN) **работают корректно** — их делает Lovable AI, а не Google. Ломается именно **обогащение мест через Google Places API**.

**Ключевая метрика по всем свежим местам:**

| Дата | Всего создано мест | Без `google_place_id` / фото |
|---|---|---|
| до 7 мая | ~0% фейлов | ✅ |
| 8 мая → сегодня | **100% фейлов** | ❌ |

Это совпадает с моментом, когда мы переключились на новый секрет `GOOGLE_API_KEY` — для него в Google Cloud **не включён биллинг**, все вызовы возвращают `REQUEST_DENIED`. Ранее мы уже перевели на SerpAPI функции `enrich-places`, `search-places`, `retry-geocode`. Но **основной путь создания мест** (`ai-trip-planner` → `enrichPlacesInline`, `add-places-to-day` → `enrichSinglePlace`, `add-attractions`) до сих пор ходит напрямую в `maps.googleapis.com/place/*` — и молча падает. У места остаются только AI-переводы, а `google_place_id`, `photos`, `address`, `latitude/longitude` — пустые.

В плане `c8e27dea` из 28 мест 20 имеют фото — это **старые** записи, к которым мы приклеились по имени. 8 «новых» (Coogee Beach, Shelly Beach, Fairlight Beach, Quay Restaurant, Tetsuya's, Dixon Street, Catalina Rose Bay, The Glenmore Hotel) — без фото и без гугл-id, ровно по этой причине.

## Что делаем

Переводим все три оставшиеся inline-энричера на SerpAPI-first с тем же fallback-паттерном, что уже применён в `enrich-places`. Логика (кеш, лимиты фото, backup_places, dedup) остаётся без изменений — меняем только транспорт «имя → google_place_id → детали → фото».

### 1. `supabase/functions/ai-trip-planner/index.ts` — `enrichSinglePlace` (строки ~1656-1830)

- Заменяем `findplacefromtext` (стр. 1686) на `serpSearchPlace(baseQuery, { lat: cityCenter?.lat, lng: cityCenter?.lng })`, забираем `place_id` и `data_id`.
- Заменяем `place/details` (стр. 1734) на `serpPlaceDetails(googlePlaceId, "en")` при промахе кеша.
- Заменяем блок скачивания фото по `photo_reference` (стр. 1758-1774) на `serpPlacePhotos(dataId, maxPhotosForTypes(types))` + прямой `fetch(url)` картинок в Storage.
- Google оставляем **только как fallback**, если `SERPAPI_KEY` не задан или SerpAPI ответил ошибкой (симметрично `enrich-places`).

### 2. `supabase/functions/add-places-to-day/index.ts`

- `findGooglePlaceId` (стр. 378-386) и `geocodePlace` (стр. 389+) → `serpSearchPlace` / `serpGeocode`.
- `enrichSinglePlace` (стр. 493-575) — та же замена трёх шагов, что и в `ai-trip-planner`.

### 3. `supabase/functions/add-attractions/index.ts`

- Пробегаемся по тем же трём вызовам (search / details / photo) и переключаем.

### 4. Разовая починка ретро-данных

- Запускаем `enrich-places` (уже на SerpAPI) батчами по 50 для всех мест, где `google_place_id IS NULL` за период с 8 мая — это ~1000+ записей. Для только что созданного плана Sydney это дозаполнит недостающие 8 мест: Coogee/Shelly/Fairlight Beach, Quay, Tetsuya's и т.д.

### 5. Проверка

- Создаю тестовый план, смотрю в логах SerpAPI-вызовы, убеждаюсь что в `places` появляются `google_place_id` + `photos` для 100% свежих записей.
- Проверяю, что на `/plan/:id` во фронте видны и картинки, и адреса.

## Технические детали

- Все нужные обёртки уже есть в `supabase/functions/_shared/serpApi.ts` (`serpSearchPlace`, `serpPlaceDetails`, `serpPlacePhotos`, `serpGeocode`).
- Секрет `SERPAPI_KEY` уже настроен и рабочий (использовался в `retry-geocode`, 20/20 OK).
- `google_places_cache` продолжает работать: ключ — Google `place_id`, который SerpAPI тоже возвращает. Никакой миграции кеша не нужно.
- `googleMetrics` продолжает считать оставшиеся fallback-запросы к Google (Directions / Static Maps).
- Никаких изменений на фронте не требуется — данные приезжают в тех же колонках.

## Что НЕ трогаем

- `translate-plan` и мультиязычные поля — они и так работают через Lovable AI.
- Directions / Maps Static / Maps JS — остаются на Google по договорённости.
- Схему БД, RLS, UI карточек мест.
