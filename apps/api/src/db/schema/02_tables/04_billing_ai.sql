-- =============================================================================
-- 02_tables/04_billing_ai.sql
-- USD credit billing, plans, Midtrans payments, FX rates, multi-provider AI
-- registry, presets, token usage telemetry, and cross-domain FKs to ai_models.
-- (Legacy token-flat tables quota_counters & token_topups removed.)
-- =============================================================================

-- 1. Plans & Pricing
CREATE TABLE IF NOT EXISTS plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE CHECK (name IN ('gratis', 'pro')),
  display_name text NOT NULL,
  price numeric(18,2) NOT NULL DEFAULT 0.00,
  billing_period text NOT NULL DEFAULT 'monthly' CHECK (billing_period IN ('monthly', 'yearly', 'lifetime')),
  quota_mode text NOT NULL DEFAULT 'daily' CHECK (quota_mode IN ('daily', 'monthly')),
  daily_token_limit bigint NOT NULL DEFAULT 0,
  monthly_token_limit bigint NOT NULL DEFAULT 0,
  base_price_usd numeric(18,6) NOT NULL DEFAULT 0.000000,
  monthly_credit_usd numeric(18,6) NOT NULL DEFAULT 0.000000,
  features jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS plan_prices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  billing_period text NOT NULL CHECK (billing_period IN ('monthly', 'yearly')),
  price numeric(18,2) NOT NULL CHECK (price >= 0),
  duration_days integer NOT NULL CHECK (duration_days > 0),
  base_price_usd numeric(18,6) NOT NULL DEFAULT 0.000000,
  monthly_credit_usd numeric(18,6) NOT NULL DEFAULT 0.000000,
  manual_price_idr numeric(18,2) DEFAULT NULL CHECK (manual_price_idr IS NULL OR manual_price_idr >= 0),
  default_base_price_usd numeric(18,6),
  default_monthly_credit_usd numeric(18,6),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_plan_prices_plan_period UNIQUE (plan_id, billing_period)
);

CREATE TABLE IF NOT EXISTS topup_packages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  display_name text NOT NULL,
  price numeric(18,2) NOT NULL CHECK (price > 0),
  tokens bigint NOT NULL CHECK (tokens > 0),
  base_price_usd numeric(18,6) NOT NULL DEFAULT 0.000000,
  credit_usd_amount numeric(18,6) NOT NULL DEFAULT 0.000000,
  duration_days integer NOT NULL DEFAULT 90,
  allowed_payment_channels text[],
  is_active boolean NOT NULL DEFAULT true,
  display_order integer NOT NULL DEFAULT 0,
  manual_price_idr numeric(18,2) DEFAULT NULL CHECK (manual_price_idr IS NULL OR manual_price_idr > 0),
  default_base_price_usd numeric(18,6),
  default_credit_usd_amount numeric(18,6),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Subscriptions & Payment History (Anonymized ON DELETE SET NULL per UU PDP)
CREATE TABLE IF NOT EXISTS subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid UNIQUE NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  plan_id uuid NOT NULL REFERENCES plans(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'past_due', 'canceled', 'trialing')),
  current_period_start timestamptz NOT NULL DEFAULT now(),
  current_period_end timestamptz,
  cancel_at_period_end boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS payment_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid,
  order_id text NOT NULL UNIQUE,
  product_type text NOT NULL DEFAULT 'subscription' CHECK (product_type IN ('subscription', 'topup')),
  gross_amount numeric(18,2) NOT NULL,
  status text NOT NULL CHECK (status IN ('pending', 'settlement', 'capture', 'deny', 'expire', 'cancel')),
  signature_verified boolean NOT NULL DEFAULT false,
  raw_event_id text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_payment_history_owner_set_null
    FOREIGN KEY (owner_id) REFERENCES owners(id) ON DELETE SET NULL
);

-- 3. USD Credit Billing (Free Policies, Wallets, FIFO Top-up Lots, Ledger, FX)
CREATE TABLE IF NOT EXISTS free_quota_policies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  policy_code text NOT NULL UNIQUE,
  display_name text NOT NULL,
  promo_label text,
  scope_type text NOT NULL DEFAULT 'global' CHECK (scope_type IN ('global', 'owner')),
  owner_id uuid REFERENCES owners(id) ON DELETE CASCADE,
  daily_credit_usd numeric(18,6) NOT NULL DEFAULT 0.010000 CHECK (daily_credit_usd >= 0),
  weekly_credit_usd numeric(18,6) NOT NULL DEFAULT 0.035000 CHECK (weekly_credit_usd >= 0),
  reset_weekday smallint NOT NULL DEFAULT 1 CHECK (reset_weekday BETWEEN 1 AND 7),
  exhausted_behavior text NOT NULL DEFAULT 'pause_ai' CHECK (exhausted_behavior IN ('pause_ai', 'deterministic_only')),
  is_unlimited boolean NOT NULL DEFAULT false,
  promo_starts_at timestamptz,
  promo_ends_at timestamptz,
  is_active boolean NOT NULL DEFAULT true,
  priority integer NOT NULL DEFAULT 0,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_free_policy_scope CHECK (
    (scope_type = 'global' AND owner_id IS NULL) OR (scope_type = 'owner' AND owner_id IS NOT NULL)
  )
);

CREATE TABLE IF NOT EXISTS credit_wallets (
  owner_id uuid PRIMARY KEY REFERENCES owners(id) ON DELETE CASCADE,
  included_balance_usd numeric(18,6) NOT NULL DEFAULT 0.000000 CHECK (included_balance_usd >= 0),
  included_allowance_usd numeric(18,6) NOT NULL DEFAULT 2.000000 CHECK (included_allowance_usd >= 0),
  included_cycle_start timestamptz,
  included_resets_at timestamptz,
  free_weekly_spent_usd numeric(18,6) NOT NULL DEFAULT 0.000000 CHECK (free_weekly_spent_usd >= 0),
  free_weekly_resets_at timestamptz,
  pro_is_unlimited boolean NOT NULL DEFAULT false,
  daily_spent_usd numeric(18,6) NOT NULL DEFAULT 0.000000 CHECK (daily_spent_usd >= 0),
  daily_resets_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS credit_topup_lots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  package_code text,
  order_id text,
  source text NOT NULL DEFAULT 'topup' CHECK (source IN ('topup', 'admin_grant', 'bonus')),
  purchased_usd numeric(18,6) NOT NULL CHECK (purchased_usd > 0),
  remaining_usd numeric(18,6) NOT NULL CHECK (remaining_usd >= 0 AND remaining_usd <= purchased_usd),
  expires_at timestamptz,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'exhausted', 'expired')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_credit_topup_lots_fifo
  ON credit_topup_lots (owner_id, status, expires_at ASC NULLS LAST, created_at ASC);

CREATE TABLE IF NOT EXISTS credit_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid REFERENCES owners(id) ON DELETE SET NULL,
  order_id text,
  request_id text,
  entry_type text NOT NULL CHECK (
    entry_type IN (
      'pro_included_cycle_grant',
      'pro_topup_purchase',
      'pro_usage_deduct',
      'pro_unlimited_usage',
      'free_guardrail_usage',
      'free_promo_guardrail_usage',
      'admin_credit_grant',
      'admin_credit_adjust',
      'topup_expired',
      'overage_uncollected'
    )
  ),
  amount_usd numeric(18,6) NOT NULL,
  provider_cost_usd numeric(18,6) NOT NULL DEFAULT 0.000000,
  billed_cost_usd numeric(18,6) NOT NULL DEFAULT 0.000000,
  balance_after_usd numeric(18,6) NOT NULL DEFAULT 0.000000,
  description text,
  actor_type text NOT NULL DEFAULT 'system' CHECK (actor_type IN ('owner', 'system', 'admin', 'midtrans')),
  actor_id text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_credit_ledger_owner_created
  ON credit_ledger (owner_id, created_at DESC);

CREATE TABLE IF NOT EXISTS fx_rates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  base_currency text NOT NULL DEFAULT 'USD',
  quote_currency text NOT NULL DEFAULT 'IDR',
  rate numeric(18,4) NOT NULL CHECK (rate > 0),
  source text NOT NULL,
  is_valid boolean NOT NULL DEFAULT true,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  fetched_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_fx_rates_pair_fetched
  ON fx_rates (base_currency, quote_currency, fetched_at DESC);

-- 4. Multi-Provider AI Registry, Models, Presets & Token Usage Telemetry
CREATE TABLE IF NOT EXISTS ai_providers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_code text UNIQUE NOT NULL,
  display_name text NOT NULL,
  driver_type text NOT NULL CHECK (
    driver_type IN (
      'vercel_gateway',
      'openrouter',
      'huggingface_router',
      'gemini_openai',
      'groq',
      'qwen_dashscope',
      'openai_compatible'
    )
  ),
  base_url text NOT NULL,
  api_key_enc bytea,
  api_key_hint text,
  extra_headers jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  last_tested_at timestamptz,
  last_test_status text CHECK (last_test_status IS NULL OR last_test_status IN ('healthy', 'error')),
  last_test_latency_ms integer,
  last_test_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_providers_active
  ON ai_providers (is_active, driver_type);

CREATE TABLE IF NOT EXISTS ai_models (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL,
  model_id text NOT NULL UNIQUE,
  tier text NOT NULL CHECK (tier IN ('free', 'pro')),
  currency text NOT NULL DEFAULT 'USD',
  enabled boolean NOT NULL DEFAULT true,
  price_input_per_1m numeric(18,4) NOT NULL DEFAULT 0.0000,
  price_output_per_1m numeric(18,4) NOT NULL DEFAULT 0.0000,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ai_model_presets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  preset_code text UNIQUE NOT NULL,
  display_name text NOT NULL,
  badge text NOT NULL,
  description text NOT NULL,
  tier_required text NOT NULL CHECK (tier_required IN ('free', 'pro')),
  provider_id uuid REFERENCES ai_providers(id) ON DELETE SET NULL,
  model_id text NOT NULL,
  fallback_model_id text,
  temperature numeric(3,2) NOT NULL DEFAULT 0.20,
  max_tokens integer NOT NULL DEFAULT 3000,
  max_input_tokens integer NOT NULL DEFAULT 16000 CHECK (max_input_tokens >= 512 AND max_input_tokens <= 2000000),
  timeout_ms integer NOT NULL DEFAULT 60000 CHECK (timeout_ms >= 5000 AND timeout_ms <= 120000),
  allowed_personas text NOT NULL DEFAULT 'both' CHECK (allowed_personas IN ('both', 'assistant', 'admin')),
  confidence_threshold numeric(3,2) NOT NULL DEFAULT 0.85,
  system_prompt_style text NOT NULL DEFAULT 'strict_json',
  strip_thinking_tags boolean NOT NULL DEFAULT false,
  supports_vision boolean NOT NULL DEFAULT false,
  supports_audio boolean NOT NULL DEFAULT false,
  supports_web_search boolean NOT NULL DEFAULT false,
  supports_reasoning boolean NOT NULL DEFAULT true,
  score numeric(4,1) NOT NULL DEFAULT 95.0,
  extra_params jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  priority_order integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_model_presets_active_priority
  ON ai_model_presets (is_active, priority_order);

CREATE TABLE IF NOT EXISTS token_usage_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  request_id text NOT NULL UNIQUE,
  model text NOT NULL,
  feature text NOT NULL,
  input_tokens integer NOT NULL DEFAULT 0 CHECK (input_tokens >= 0),
  output_tokens integer NOT NULL DEFAULT 0 CHECK (output_tokens >= 0),
  total_tokens integer NOT NULL DEFAULT 0 CHECK (total_tokens >= 0),
  cost_estimate numeric(18,6) NOT NULL DEFAULT 0.000000,
  provider_cost_usd numeric(18,6) NOT NULL DEFAULT 0.000000,
  billed_cost_usd numeric(18,6) NOT NULL DEFAULT 0.000000,
  billing_mode text NOT NULL DEFAULT 'free_weekly',
  is_guardrail boolean NOT NULL DEFAULT false,
  latency_ms integer CHECK (latency_ms >= 0),
  status text NOT NULL DEFAULT 'ok' CHECK (status IN ('ok', 'error', 'timeout')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_token_usage_logs_feature
    CHECK (feature IN ('chat', 'ocr', 'report', 'audio', 'guardrail', 'moderation', 'behavior', 'simulate', 'translate'))
);

-- 5. Cross-Domain Foreign Keys (bot_configs -> ai_models)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_bot_configs_selected_model') THEN
    ALTER TABLE bot_configs
      ADD CONSTRAINT fk_bot_configs_selected_model
      FOREIGN KEY (selected_model_id) REFERENCES ai_models(model_id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'bot_configs_assistant_model_id_fkey') THEN
    ALTER TABLE bot_configs
      ADD CONSTRAINT bot_configs_assistant_model_id_fkey
      FOREIGN KEY (assistant_model_id) REFERENCES ai_models(model_id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'bot_configs_admin_model_id_fkey') THEN
    ALTER TABLE bot_configs
      ADD CONSTRAINT bot_configs_admin_model_id_fkey
      FOREIGN KEY (admin_model_id) REFERENCES ai_models(model_id) ON DELETE SET NULL;
  END IF;
END;
$$;
