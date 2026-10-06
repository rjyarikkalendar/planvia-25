## Порядок работ
1. Тарифы Pro в Stripe, страница подписки с выбором Plus / Creator / Agency.
2. Профиль Pro: ник, логотип, цвет; публичная страница плана с личной меткой.
3. Учёт кликов и импорт покупок, начисление кешбэка.
4. Кабинет Pro с аналитикой и балансом; списание баланса в счёт подписки.
5. Клиенты и шаблоны для Agency.
6. Переводы EN/RU/ES/DE, проверка на мобильных и десктопе, релиз-ноты.

## Важно
- Покупки подтверждаются только по отчётам партнёров. Для Travelpayouts нужен API-токен с вашего аккаунта. Omio заработает после одобрения партнёрства. До этого считаются только клики.
- Новые таблицы создадутся, когда вы примете черновик. Запуск серверных функций затронет рабочий сайт, поэтому перед ним я спрошу ваше подтверждение.

## Технические детали
- Таблицы: `pro_profiles` (handle, brand, tier), `agency_clients`, `affiliate_clicks` (sub_id, plan_id, partner), `affiliate_conversions` (partner, amount, commission, status), `cashback_ledger` (начисления и списания). У каждой есть GRANT и RLS по `auth.uid()`; кешбэк пишет только сервер.
- `user_subscriptions.plan_tier` расширяется значениями `pro_creator` и `pro_agency`. Функция `has_pro_tier()` проверяет тариф.
- Edge functions: `track-affiliate-click` (redirect с sub_id), `import-affiliate-conversions` (cron, Travelpayouts statistics API), `apply-cashback` (Stripe customer balance credit перед инвойсом). `create-plus-checkout` получает новые price.
- Сначала начисления создаются со статусом pending. Когда партнёр подтверждает покупку, статус становится confirmed и деньги попадают в баланс.
