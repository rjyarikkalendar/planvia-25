- [x] Update frontend-only PlanVIA branding, matching homepage metadata and four-language homepage copy; database content preserved, desktop/mobile checks passed for en/es/ru/de, not published.
- [x] Correct legal update dates to 28 October 2026 and Spanish owner disclosures in four languages; shared About/policy navigation and preserved homepage footer link verified in browser, with no runtime errors.
- [x] Extend lossless photo delivery/lazy loading to catalogue, profile, itinerary, gallery, booking and admin thumbnails; split all route pages and defer planner map/place panel. Six additional pixel-identical photos saved 48,101 bytes; 17 tests and mobile browser checks passed with no runtime errors.
- [ ] Verify the 2.5-second mobile target after owner publication — production baseline on throttled 4G: /auth LCP 10.50s, /plans 17.20s, /ai-planner 10.37s. Updated production bundles are not published, so post-change speed is unverified; private profile/admin flows cannot be tested with external unmanaged auth.
- [x] Add consent-gated GA4 sign_up, trip_creation_started and trip_created; 17 tests passed and browser event dispatch/deduplication checked. Live authenticated signup/creation and GA report receipt remain unverified (external unmanaged auth); OAuth uses a conservative timestamp check.
- [x] Connect consent-gated GA4 with sitewide page, visibility and interaction events; browser verified consent, navigation, clicks and withdrawal; six tests passed.
- [ ] Complete GA4 report configuration — owner must disable Enhanced measurement and register element_id/page_path/language dimensions in GA4; connector cannot manage GA4 settings or verify report receipt.
- [x] Compact horizontally scrollable home service tiles and translated pages.
- [x] Add Google/Apple login with supplied profile names/avatars, password visibility and consent-gated registration (four consent tests and public registration checks passed).
- [x] Restyle concierge conversation and loading with a stork identity.
- [ ] Verify completed social login and live concierge responses — authenticated end-to-end checks unavailable for external unmanaged Supabase; requires owner testing.
- [x] Locale-aware flight/car widgets, hotel referral, train form, eSIM country picker awaiting partner URL.
- [x] Exact-day trip planner slider.
- [x] Prepare admin-controlled paginated European city sync without executing the bulk job.
- [x] Prepare admin-only job-status database policies and guard edge status reads.
- [x] Prefill the "To" field of the plan-page flight widget with the plan's city (IATA via partner autocomplete). Live once the draft is accepted — the plan API change ships with acceptance.
- [x] Let flight date calendars extend past the widget on service, booking, and plan pages.
- [x] Add Omio European rail search alongside the existing Russia/CIS rail form; no affiliate attribution until approved by Omio/Travelpayouts.
- [ ] Connect eSIM offer widget — blocked on partner script or URL for country-specific offers.
- [ ] Send release note to Telegram — blocked on explicit user click (send-release flow).
- [x] Redesign planner destination step with map, better suggestions and multi-place selection; alternate two slowed videos in a larger overlapping header.
- [x] Animate the six home service tiles with generated motion on hover/focus and a matching color reveal.
- [x] Replace nearly static train and hotel tile clips with visibly moving videos.
- [x] Autoplay visible mobile service tiles at 0.8× speed; autoplay all desktop tiles and dissolve their tint on hover.
- [x] Add persistent system-aware dark theme with a radial transition, German interface with English content fallbacks, and English admin management screens.

## Blog and concierge
- [x] Add BabyLoveGrowth blog: all 3 English articles imported; secure sequential importer, renewable lease, cooldown and hourly job enabled; browser index/post/images checked, static HTML and sitemap generated. Provider supplies no JSON-LD for these articles; null blocks omitted. Not published.
- [ ] Confirm published blog crawler source after owner publication; static per-post heads are prepared but live hosting of clean article URLs cannot be verified before publishing. Refresh sitemap/static snapshot when more articles arrive.
- [x] Switch concierge OpenRouter model to openai/gpt-5-mini; deployed, real provider response 200 and both existing provider tests passed. Authenticated account/history verification remains blocked by external unmanaged auth.

## Current account requests
- [ ] Configure Google OAuth credentials in external Supabase Authentication → Providers → Google — live goplanvia.com/auth returns "Unsupported provider: missing OAuth secret"; uploaded Web OAuth JSON contains both credentials, but hosted provider settings cannot be edited by available tools. Owner must save them there and configure Google callback plus Supabase /auth redirect, then retry login.
- [ ] Set OpenRouter spending cap to EUR 15 per week — blocked: linked inference key cannot manage limits; owner must set weekly USD 16.70 cap in OpenRouter or provide management authorization. This fixed USD approximation is not a strict EUR cap as exchange rates change.
- [x] Report current OpenRouter model rates and measured key usage: current key limit USD 50 monthly, usage USD 0.14175; rates read from current model catalogue.
- [x] Restyle site notifications as compact themed top banners; catalogue retry triggers another request, desktop light/mobile dark screenshots verified without horizontal overflow. Concierge budget errors explain unavailability, ambiguous failures restore message for review; authenticated flow remains unavailable on external Supabase.
- [x] Switch concierge to the owner's OpenRouter connector, preserving the current model and Responses stream; credential check and model call return 200, two tests pass, function deployed.
- [ ] Verify authenticated concierge response and saved history in the UI — external unmanaged Supabase has no usable test session; deployed endpoint correctly returns auth_required without one. Connector still relies on Lovable transport; direct-HTTP independence is not established.
- [x] Grant complimentary Plus to the two requested moblha.com accounts; both has_active_subscription checks return true, with no expiry or Stripe subscription.
- [x] Explain the concierge's configured openai/gpt-6-astra model, Lovable AI funding and itinerary/history token consumption.

## PlanVia Plus
- [x] Update Plus prices in the page and Stripe checkout, label recurring billing, link and verify all five legal pages (Oct 8; three price tests passed).
- [ ] Complete full legal postal address — owner name, NIE, Alicante, VAT status and email supplied and displayed; street address and postcode have not been supplied.
- [x] AI-консьерж на странице плана (чат, история в аккаунте, 3 бесплатных вопроса) — заработает после принятия драфта и развёртывания функции
- [ ] Stripe (свой аккаунт): create-checkout, customer-portal, stripe-webhook — ждёт подтверждения пользователя
- [x] Карточки советов по дням, чек-лист сборов (Plus-инструменты → консьерж)
- [x] PDF-экспорт и офлайн-просмотр (Plus)
- [ ] Умное редактирование (пересобрать день, заменить место, часы работы)
- [ ] Совместные поездки
- [x] Релиз-ноты 1.8: изменения после 1.7, ограничения и незавершённые проверки (18 октября 2026).
- [x] Read latest production visit totals and provide the Lovable analytics location (18 October 2026).
- [x] Losslessly compress homepage photographs: 228,836 bytes saved, identical pixels verified, originals preserved, two tests and homepage loading checks passed.
- [ ] PlanVia Pro (hidden, PRO_ENABLED=false; migration parked): enable later, needs TRAVELPAYOUTS_API_TOKEN
- [ ] Plus payments: accept draft, deploy create-plus-checkout + stripe-webhook + plan-concierge from main thread, add STRIPE_WEBHOOK_SECRET, test card 4242, publish
