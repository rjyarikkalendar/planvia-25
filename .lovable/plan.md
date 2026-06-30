
## Этап 1. Лимиты создания планов

**База данных:**
- Таблица `plan_creation_log` (ip_hash, fingerprint, user_id, created_at) — для счётчиков.
- Таблица `user_subscriptions` (user_id, status, plan_tier, current_period_end, stripe_subscription_id).
- Security-definer функция `can_create_plan(user_id, ip_hash, fingerprint)` возвращает `{allowed, reason, used, limit}`.

**Правила:**
- Аноним: 1 план (по IP-хешу + fingerprint, окно "за всё время").
- Авторизованный без подписки: 5 планов суммарно (PERSON access).
- С активной подпиской: без лимита.

**Edge функция:** В начале `ai-trip-planner` вызывать `can_create_plan` — при превышении вернуть 402 с `reason: "limit_reached" | "upgrade_required"`.

**Фронт:** В `AiPlanner.tsx` ловить 402, показывать модалку «Лимит исчерпан» с CTA «Войти» (для анонима) или «Оформить подписку».

---

## Этап 2. Stripe-подписка (10€ / 2 мес)

1. `recommend_payment_provider` → `enable_stripe_payments` (seamless, MoR — full compliance).
2. `batch_create_product`: продукт «Planvia Plus», цена 10€ recurring каждые 2 месяца, tax code `txcd_10103001` (SaaS).
3. Edge функции:
   - `create-checkout` (auth) — создаёт Checkout Session, success/cancel URL → `/profile?sub=success`.
   - `customer-portal` — для отмены/управления.
   - `stripe-webhook` (verify_jwt=false) — слушает `customer.subscription.*`, `checkout.session.completed`, апдейтит `user_subscriptions`.
4. Страница `/subscription` с описанием тарифа и кнопкой оплаты. CTA на лимит-модалке открывает её.

---

## Этап 3. Подтверждение почты через Supabase OTP

- Перевести регистрацию на `supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true } })` + `verifyOtp({ type: 'email', token, email })`.
- В `register-user` сохранять `fullName/phone` в `profiles` после verifyOtp.
- Новый публичный API-эндпоинт `POST /functions/v1/auth/verify-otp` (для iOS) — принимает `{email, code}`, проксирует в `auth.verifyOtp`, возвращает session.
- Параллельный эндпоинт `POST /functions/v1/auth/send-otp` — `{email}`.
- Удалить ручную таблицу `email_verification_code` из profiles (или оставить для legacy).
- Поправить редирект после verify в web — нормальная навигация в `/`.

---

## Этап 4. Профиль: Поддержка + О нас

- В `Profile.tsx` добавить:
  - Кнопка «Поддержка» → `mailto:support@yourplanvia.com`.
  - Ссылка «О нас» → `/about`.
  - Ссылки «Условия использования», «Политика конфиденциальности».

---

## Этап 5. Легальные страницы (EU compliance)

Новые роуты с контентом на EN/RU/ES (i18n):
- `/about` — о компании, миссия, контакты.
- `/terms` — Terms of Service.
- `/privacy` — Privacy Policy (GDPR: контролёр данных, юр. адрес, права субъекта, retention, DPO email, cookie consent).
- `/cookies` — Cookie Policy.
- `/refund` — политика возвратов (для подписки).
- `/imprint` — Impressum (требование DE/AT).

В форме регистрации — обязательный чекбокс «Я принимаю Условия и Политику конфиденциальности» со ссылками. Без галки — кнопка disabled.

Cookie-баннер на главной (минимальный: «accept / reject non-essential»).

---

## Этап 6. Публичные планы только для админа + «Добавить к себе»

**БД:**
- Уже есть `access` enum (TEMPORARY/PERSON/ALL). ALL = публичный.
- RLS на `trip_plans` и `trip_plan_places`: UPDATE/DELETE для `access='ALL'` только если `has_role(auth.uid(),'admin')` или владелец совпадает.
- Создать роль `app_role` enum + таблицу `user_roles` + функцию `has_role` (по гайду).
- Назначить `rjyarik@gmail.com` админом.

**Эндпоинт:** `POST /functions/v1/plans/clone/{id}` — копирует `trip_plan` (новый id, `user_id=auth.uid()`, `access='PERSON'`) и все `trip_plan_places`. Проверяет лимит через `can_create_plan`.

**UI на странице плана:**
- Если план `ALL` и не принадлежит юзеру — баннер «Это публичный план. Чтобы редактировать — добавьте его в свои» + кнопка «Добавить к себе».
- Все edit-контролы (drag, удаление, AI-добавление) скрыты/disabled.
- После клонирования redirect на новый план.

---

## Этап 7. Безопасность

После 1–6 запустить `security--run_security_scan` и закрыть findings (RLS, GRANT, search_path функций).

---

## Локализация

Все новые UI-строки добавляются в `src/i18n/i18n.ts` для en/ru/es. Легальные страницы — отдельные md/tsx секции с переводом.

---

## Технические детали

- Fingerprint: использовать `@fingerprintjs/fingerprintjs` (open-source) на фронте, передавать hash в API.
- IP получаем из заголовка `x-forwarded-for` в edge функции, хешируем sha256+соль.
- Stripe webhook secret → `add_secret STRIPE_WEBHOOK_SECRET`.
- Все новые edge функции деплоятся автоматически.

---

## Порядок выполнения

1. Лимиты + БД для подписок (без Stripe)
2. Stripe enable + checkout/webhook + страница подписки
3. OTP-флоу + iOS-эндпоинты
4. Профиль (поддержка/о нас)
5. Легальные страницы + чекбокс согласия + cookie banner
6. Роли + клонирование публичных планов + UI
7. Security scan и фиксы

Каждый этап завершается отдельным релиз-нотом.
