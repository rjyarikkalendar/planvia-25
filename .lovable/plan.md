## Backfill Pilot + Admin UI + Image Source Audit

### 1. Temporary admin UI for backfill
Add a "Backfill places" card to `src/pages/AdminPlans.tsx` (admin-only, behind existing `AdminGuard`):
- Inputs: `limit` (default 30), `concurrency` (default 4), `dryRun` toggle (default off for pilot).
- Button "Run backfill" → calls `supabase.functions.invoke('backfill-places', { body: {...} })` (uses the current admin's JWT; `rjyarik@gmail.com` is in `ADMIN_EMAILS`, so auth passes).
- Renders response JSON: totals per status (`enriched`, `already_enriched`, `merged_duplicate`, `no_match`, `no_details`, `error`) and the full `results[]` list with `placeId`, `status`, `photos`, `gid`.
- Copy-to-clipboard for the affected `placeId` list so you can spot-check in the DB / on the site.
- Marked "TEMP — remove after backfill" in a comment; kept isolated so it's easy to delete.

### 2. Pilot run (30 places)
Once the button ships, you click it with `limit: 30, concurrency: 4, dryRun: false`. I then:
- Query `places` for those 30 IDs and report: which got `google_place_id`, how many `photos` each got, and confirm every URL starts with `https://nuhiqahpbaqblcraazwn.supabase.co/storage/v1/object/public/images/places/…` (i.e. S3-only, no `maps.googleapis.com` / `serpapi.com` leakage).
- Fetch a handful of those Storage URLs to confirm 200 OK.
- Pull matching `trip_plan_places` → `trip_plans` so you have direct links like `/plan/{id}` to eyeball on the web.
- Check `edge_function_logs` for `backfill-places` to surface any per-place failures.

### 3. Web-side image rendering audit
Re-verify that the frontend only reads image URLs from our DB (never re-fetches from Google/SerpAPI at render time):
- `src/pages/Index.tsx`, `src/pages/Route.tsx`, `src/components/TripDay.tsx`, `src/components/PlaceDetailPanel.tsx`, `src/components/DestinationCard.tsx`, `src/components/EventCard.tsx`, `src/components/BannerCarousel.tsx`, `src/hooks/usePlaceDetails.ts`, `src/api/placesApi.ts`, `src/api/tripPlanPlacesApi.ts`.
- Grep for any `maps.googleapis.com/maps/api/place/photo` or `serpapi` references in `src/**` and remove/replace if found.
- Confirm all `<img src=…>` for places bind to `place.photos[i]` (already Storage URLs) or `place.multilingual`, not to any computed Google URL.

### 4. Backend write-path audit (S3-only invariant)
Re-check that every code path that writes to `places.photos` uploads to the `images` bucket first and writes only Storage URLs:
- `supabase/functions/backfill-places/index.ts` ✅ (already correct)
- `supabase/functions/ai-trip-planner/index.ts`
- `supabase/functions/add-places-to-day/index.ts`
- `supabase/functions/add-attractions/index.ts`
- `supabase/functions/enrich-places/index.ts`
- `supabase/functions/update-place-images/index.ts`
- `supabase/functions/migrate-place-images/index.ts`
- `supabase/functions/api-n8n-trip/index.ts`
- `supabase/functions/_shared/placeEnrichment.ts` (helper only — must not be called with results written straight to DB)

For each: verify the pattern is `resolvePhotoUrls → fetch → storage.upload('images', places/{id}/{n}.{ext}) → push public URL → update places.photos`. Fix any function that still writes raw Google/SerpAPI URLs.

### 5. Deliverables back to you
- Screenshot-ready list of the 30 affected `placeId`s + parent `trip_plan_id`s so you can open them on the web.
- Confirmation that all new `places.photos` entries are S3 URLs.
- Audit summary: files reviewed, any leaks found, and fixes applied.
- Note: the temporary admin button stays until you say "remove backfill UI".

### Not in scope for this plan
- No schema changes.
- No changes to Directions/Maps caching (separate track).
- No automatic scheduling of the full 1086-place backfill — that happens after the pilot looks good.
