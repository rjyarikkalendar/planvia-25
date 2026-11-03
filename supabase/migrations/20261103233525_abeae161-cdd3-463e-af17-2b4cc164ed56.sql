ALTER TABLE public.user_subscriptions DROP CONSTRAINT IF EXISTS user_subscriptions_user_id_key;
ALTER TABLE public.user_subscriptions
  ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'stripe',
  ADD COLUMN IF NOT EXISTS apple_original_transaction_id text,
  ADD COLUMN IF NOT EXISTS apple_transaction_id text,
  ADD COLUMN IF NOT EXISTS apple_product_id text,
  ADD COLUMN IF NOT EXISTS apple_environment text,
  ADD COLUMN IF NOT EXISTS apple_signed_date timestamptz,
  ADD COLUMN IF NOT EXISTS revoked_at timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS user_subscriptions_stripe_user_uniq ON public.user_subscriptions(user_id) WHERE source = 'stripe';
CREATE UNIQUE INDEX IF NOT EXISTS user_subscriptions_apple_otid_uniq ON public.user_subscriptions(apple_original_transaction_id) WHERE apple_original_transaction_id IS NOT NULL;

CREATE TABLE public.app_store_transactions (
  transaction_id text PRIMARY KEY,
  original_transaction_id text NOT NULL,
  user_id uuid NOT NULL,
  product_id text NOT NULL,
  environment text NOT NULL,
  web_order_line_item_id text,
  purchase_date timestamptz NOT NULL,
  expires_date timestamptz NOT NULL,
  revocation_date timestamptz,
  payload jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.app_store_transactions TO service_role;
ALTER TABLE public.app_store_transactions ENABLE ROW LEVEL SECURITY;
CREATE INDEX app_store_transactions_otid ON public.app_store_transactions(original_transaction_id);