-- Migration: 049_usd_credit_billing.sql
-- Description: Transition plans, top-ups, AI pricing, wallets, FX rates, and Free quota policies to USD credit accounting.

-- 1. Update plans & plan_prices for USD Credit Model ($5/mo, $50/yr, $2/mo included credit, 2 channels active)
ALTER TABLE plans
  ADD COLUMN IF NOT EXISTS base_price_usd numeric(18,6) NOT NULL DEFAULT 0.000000,
  ADD COLUMN IF NOT EXISTS monthly_credit_usd numeric(18,6) NOT NULL DEFAULT 0.000000;

UPDATE plans
SET display_name = 'Paket Gratis',
    price = 0.00,
    base_price_usd = 0.000000,
    monthly_credit_usd = 0.000000,
    features = '{"max_channels": 2, "priority_support": false, "mcp_enabled": false, "multimodal_enabled": false}'::jsonb,
    updated_at = now()
WHERE name = 'gratis';

UPDATE plans
SET display_name = 'Paket Pro UMKM',
    base_price_usd = 5.000000,
    monthly_credit_usd = 2.000000,
    features = '{"max_channels": 2, "max_channels_expansion_limit": 5, "priority_support": true, "mcp_enabled": true, "multimodal_enabled": true}'::jsonb,
    updated_at = now()
WHERE name = 'pro';

ALTER TABLE plan_prices
  ADD COLUMN IF NOT EXISTS base_price_usd numeric(18,6) NOT NULL DEFAULT 0.000000,
  ADD COLUMN IF NOT EXISTS monthly_credit_usd numeric(18,6) NOT NULL DEFAULT 0.000000;

INSERT INTO plan_prices (plan_id, billing_period, price, duration_days, base_price_usd, monthly_credit_usd)
SELECT p.id, v.period, v.fallback_idr, v.days, v.usd, v.included_usd
FROM plans p
CROSS JOIN LATERAL (
  VALUES
    ('gratis', 'monthly', 0.00, 30, 0.000000, 0.000000),
    ('pro', 'monthly', 93500.00, 30, 5.000000, 2.000000),
    ('pro', 'yearly', 930500.00, 365, 50.000000, 2.000000)
) AS v(plan_name, period, fallback_idr, days, usd, included_usd)
WHERE p.name = v.plan_name
ON CONFLICT (plan_id, billing_period) DO UPDATE
SET duration_days = EXCLUDED.duration_days,
    base_price_usd = EXCLUDED.base_price_usd,
    monthly_credit_usd = EXCLUDED.monthly_credit_usd,
    updated_at = now();

-- Fix legacy bug: Free subscriptions must never expire (current_period_end = NULL)
UPDATE subscriptions s
SET current_period_end = NULL,
    updated_at = now()
FROM plans p
WHERE s.plan_id = p.id
  AND p.name = 'gratis'
  AND s.current_period_end IS NOT NULL;

-- 2. Upgrade topup_packages for USD Top-Up Packs ($3, $5, $10->$10.50, $25->$27)
ALTER TABLE topup_packages
  ADD COLUMN IF NOT EXISTS base_price_usd numeric(18,6) NOT NULL DEFAULT 0.000000,
  ADD COLUMN IF NOT EXISTS credit_usd_amount numeric(18,6) NOT NULL DEFAULT 0.000000,
  ADD COLUMN IF NOT EXISTS duration_days integer NOT NULL DEFAULT 90,
  ADD COLUMN IF NOT EXISTS allowed_payment_channels text[],
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS display_order integer NOT NULL DEFAULT 0;

UPDATE topup_packages
SET is_active = false,
    updated_at = now()
WHERE name = 'standard_topup';

INSERT INTO topup_packages (
  name, display_name, price, tokens, base_price_usd, credit_usd_amount, duration_days, allowed_payment_channels, is_active, display_order
)
VALUES
  ('credit_starter', 'Kredit AI Hemat ($3)', 56000.00, 1, 3.000000, 3.000000, 90, ARRAY['qris','gopay','shopeepay','other_qris'], true, 1),
  ('credit_standard', 'Kredit AI Standar ($5)', 93500.00, 1, 5.000000, 5.000000, 90, NULL, true, 2),
  ('credit_growth', 'Kredit AI Growth ($10 + Bonus $0.50)', 186500.00, 1, 10.000000, 10.500000, 90, NULL, true, 3),
  ('credit_scale', 'Kredit AI Scale ($25 + Bonus $2.00)', 466000.00, 1, 25.000000, 27.000000, 180, NULL, true, 4)
ON CONFLICT (name) DO UPDATE
SET display_name = EXCLUDED.display_name,
    base_price_usd = EXCLUDED.base_price_usd,
    credit_usd_amount = EXCLUDED.credit_usd_amount,
    duration_days = EXCLUDED.duration_days,
    allowed_payment_channels = EXCLUDED.allowed_payment_channels,
    is_active = EXCLUDED.is_active,
    display_order = EXCLUDED.display_order,
    updated_at = now();

-- 3. Free Quota Policies Table (Weekly Allowance + Admin Promo Unlimited Switch)
CREATE TABLE IF NOT EXISTS free_quota_policies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  policy_code text NOT NULL UNIQUE,
  display_name text NOT NULL,
  promo_label text,
  scope_type text NOT NULL DEFAULT 'global' CHECK (scope_type IN ('global', 'owner')),
  owner_id uuid REFERENCES owners(id) ON DELETE CASCADE,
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

INSERT INTO free_quota_policies (
  policy_code, display_name, promo_label, scope_type, weekly_credit_usd, reset_weekday, exhausted_behavior, is_unlimited, is_active, priority, notes
)
VALUES (
  'default_weekly_free',
  'Kuota Mingguan Standar Akun Gratis',
  NULL,
  'global',
  0.035000,
  1,
  'pause_ai',
  false,
  true,
  0,
  'Default subsidi mingguan guardrail ($0.035/minggu, reset Senin 00:00 waktu usaha).'
)
ON CONFLICT (policy_code) DO NOTHING;

-- 4. Credit Wallets, Top-up Lots, Append-Only Ledger & FX Rates
CREATE TABLE IF NOT EXISTS credit_wallets (
  owner_id uuid PRIMARY KEY REFERENCES owners(id) ON DELETE CASCADE,
  included_balance_usd numeric(18,6) NOT NULL DEFAULT 0.000000 CHECK (included_balance_usd >= 0),
  included_allowance_usd numeric(18,6) NOT NULL DEFAULT 2.000000 CHECK (included_allowance_usd >= 0),
  included_cycle_start timestamptz,
  included_resets_at timestamptz,
  free_weekly_spent_usd numeric(18,6) NOT NULL DEFAULT 0.000000 CHECK (free_weekly_spent_usd >= 0),
  free_weekly_resets_at timestamptz,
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

-- Seed conservative baseline FX rate if table empty
INSERT INTO fx_rates (base_currency, quote_currency, rate, source, is_valid)
SELECT 'USD', 'IDR', 18273.2100, 'seed-baseline-2026-11', true
WHERE NOT EXISTS (SELECT 1 FROM fx_rates WHERE base_currency = 'USD' AND quote_currency = 'IDR');

-- 5. Preserve anonymized fiscal records upon UU PDP erasure (017_erasure.sql)
ALTER TABLE payment_history ALTER COLUMN owner_id DROP NOT NULL;
DO $$
DECLARE
  v_fk text;
BEGIN
  SELECT tc.constraint_name INTO v_fk
  FROM information_schema.table_constraints tc
  JOIN information_schema.key_column_usage kcu ON tc.constraint_name = kcu.constraint_name
  WHERE tc.table_name = 'payment_history'
    AND tc.constraint_type = 'FOREIGN KEY'
    AND kcu.column_name = 'owner_id'
  LIMIT 1;
  IF v_fk IS NOT NULL THEN
    EXECUTE format('ALTER TABLE payment_history DROP CONSTRAINT %I', v_fk);
  END IF;
  ALTER TABLE payment_history
    ADD CONSTRAINT fk_payment_history_owner_set_null
    FOREIGN KEY (owner_id) REFERENCES owners(id) ON DELETE SET NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_payment_history_owner_immutable ON payment_history;
CREATE OR REPLACE FUNCTION trigger_prevent_nonnull_owner_id_change()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.owner_id IS DISTINCT FROM NEW.owner_id AND NEW.owner_id IS NOT NULL THEN
    RAISE EXCEPTION 'owner_id is immutable and cannot be transferred';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_payment_history_owner_immutable
BEFORE UPDATE ON payment_history
FOR EACH ROW EXECUTE FUNCTION trigger_prevent_nonnull_owner_id_change();

-- 6. AI Models & Token Usage Logs -> Pure USD pricing
ALTER TABLE ai_models ALTER COLUMN currency SET DEFAULT 'USD';
UPDATE ai_models
SET currency = 'USD',
    price_input_per_1m = CASE model_id
      WHEN 'openai/gpt-4o-mini' THEN 0.1500
      WHEN 'gpt-4o-mini' THEN 0.1500
      WHEN 'openai/gpt-4o' THEN 2.5000
      WHEN 'gpt-4o' THEN 2.5000
      WHEN 'google/gemini-2.5-flash' THEN 0.1500
      WHEN 'nvidia/nemotron-3.5-lightning-free' THEN 0.0000
      WHEN 'gemini-1.5-flash' THEN 0.0750
      WHEN 'gemini-1.5-pro' THEN 1.2500
      ELSE ROUND(price_input_per_1m / 16000.0, 4)
    END,
    price_output_per_1m = CASE model_id
      WHEN 'openai/gpt-4o-mini' THEN 0.6000
      WHEN 'gpt-4o-mini' THEN 0.6000
      WHEN 'openai/gpt-4o' THEN 10.0000
      WHEN 'gpt-4o' THEN 10.0000
      WHEN 'google/gemini-2.5-flash' THEN 0.6000
      WHEN 'nvidia/nemotron-3.5-lightning-free' THEN 0.0000
      WHEN 'gemini-1.5-flash' THEN 0.3000
      WHEN 'gemini-1.5-pro' THEN 5.0000
      ELSE ROUND(price_output_per_1m / 16000.0, 4)
    END,
    updated_at = now()
WHERE currency = 'IDR';

ALTER TABLE token_usage_logs
  ADD COLUMN IF NOT EXISTS provider_cost_usd numeric(18,6) NOT NULL DEFAULT 0.000000,
  ADD COLUMN IF NOT EXISTS billed_cost_usd numeric(18,6) NOT NULL DEFAULT 0.000000,
  ADD COLUMN IF NOT EXISTS billing_mode text NOT NULL DEFAULT 'free_weekly',
  ADD COLUMN IF NOT EXISTS is_guardrail boolean NOT NULL DEFAULT false;

-- Update feature CHECK constraint on token_usage_logs to cover audio/moderation/behavior/simulate
DO $$
DECLARE
  v_chk text;
BEGIN
  SELECT conname INTO v_chk FROM pg_constraint
  WHERE conrelid = 'token_usage_logs'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) LIKE '%feature%';
  IF v_chk IS NOT NULL THEN
    EXECUTE format('ALTER TABLE token_usage_logs DROP CONSTRAINT %I', v_chk);
  END IF;
  ALTER TABLE token_usage_logs
    ADD CONSTRAINT chk_token_usage_logs_feature
    CHECK (feature IN ('chat', 'ocr', 'report', 'audio', 'guardrail', 'moderation', 'behavior', 'simulate', 'translate'));
END;
$$;

CREATE OR REPLACE FUNCTION trigger_calc_token_usage_cost()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_model RECORD;
BEGIN
  NEW.total_tokens := COALESCE(NEW.input_tokens, 0) + COALESCE(NEW.output_tokens, 0);

  IF COALESCE(NEW.provider_cost_usd, 0) > 0 THEN
    IF COALESCE(NEW.cost_estimate, 0) = 0 THEN
      NEW.cost_estimate := COALESCE(NEW.billed_cost_usd, NEW.provider_cost_usd);
    END IF;
    RETURN NEW;
  END IF;

  SELECT price_input_per_1m, price_output_per_1m INTO v_model
  FROM ai_models WHERE model_id = NEW.model;

  IF v_model.price_input_per_1m IS NOT NULL THEN
    NEW.provider_cost_usd := ROUND(
      (NEW.input_tokens::numeric * v_model.price_input_per_1m / 1000000.0) +
      (NEW.output_tokens::numeric * v_model.price_output_per_1m / 1000000.0),
      6
    );
  END IF;

  IF COALESCE(NEW.billed_cost_usd, 0) = 0 THEN
    NEW.billed_cost_usd := NEW.provider_cost_usd;
  END IF;
  NEW.cost_estimate := NEW.billed_cost_usd;
  RETURN NEW;
END;
$$;

-- 7. Apply RLS, Defaults & Grants on New Tables
DO $$
DECLARE
  t regclass;
BEGIN
  FOR t IN SELECT unnest(ARRAY[
    'free_quota_policies'::regclass,
    'credit_wallets'::regclass,
    'credit_topup_lots'::regclass,
    'credit_ledger'::regclass,
    'fx_rates'::regclass
  ]) LOOP
    CALL util_apply_tenant_defaults(t);
  END LOOP;
END;
$$;

-- Allow NULL anonymization on credit_ledger too
DROP TRIGGER IF EXISTS trg_credit_ledger_owner_immutable ON credit_ledger;
CREATE TRIGGER trg_credit_ledger_owner_immutable
BEFORE UPDATE ON credit_ledger
FOR EACH ROW EXECUTE FUNCTION trigger_prevent_nonnull_owner_id_change();

DROP POLICY IF EXISTS public_select_free_quota_policies ON free_quota_policies;
CREATE POLICY public_select_free_quota_policies ON free_quota_policies
  FOR SELECT TO meseid_owner_ctx, meseid_system_ctx
  USING (owner_id IS NULL OR owner_id = (SELECT app_owner_id()));

DROP POLICY IF EXISTS admin_all_free_quota_policies ON free_quota_policies;
CREATE POLICY admin_all_free_quota_policies ON free_quota_policies
  FOR ALL TO meseid_admin_ctx USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS system_all_free_quota_policies ON free_quota_policies;
CREATE POLICY system_all_free_quota_policies ON free_quota_policies
  FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS owner_select_credit_wallets ON credit_wallets;
CREATE POLICY owner_select_credit_wallets ON credit_wallets
  FOR SELECT TO meseid_owner_ctx USING (owner_id = (SELECT app_owner_id()));
DROP POLICY IF EXISTS admin_select_credit_wallets ON credit_wallets;
CREATE POLICY admin_select_credit_wallets ON credit_wallets FOR SELECT TO meseid_admin_ctx USING (true);
DROP POLICY IF EXISTS system_all_credit_wallets ON credit_wallets;
CREATE POLICY system_all_credit_wallets ON credit_wallets FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS owner_select_credit_topup_lots ON credit_topup_lots;
CREATE POLICY owner_select_credit_topup_lots ON credit_topup_lots
  FOR SELECT TO meseid_owner_ctx USING (owner_id = (SELECT app_owner_id()));
DROP POLICY IF EXISTS admin_select_credit_topup_lots ON credit_topup_lots;
CREATE POLICY admin_select_credit_topup_lots ON credit_topup_lots FOR SELECT TO meseid_admin_ctx USING (true);
DROP POLICY IF EXISTS system_all_credit_topup_lots ON credit_topup_lots;
CREATE POLICY system_all_credit_topup_lots ON credit_topup_lots FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS owner_select_credit_ledger ON credit_ledger;
CREATE POLICY owner_select_credit_ledger ON credit_ledger
  FOR SELECT TO meseid_owner_ctx USING (owner_id = (SELECT app_owner_id()));
DROP POLICY IF EXISTS admin_select_credit_ledger ON credit_ledger;
CREATE POLICY admin_select_credit_ledger ON credit_ledger FOR SELECT TO meseid_admin_ctx USING (true);
DROP POLICY IF EXISTS system_all_credit_ledger ON credit_ledger;
CREATE POLICY system_all_credit_ledger ON credit_ledger FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS all_select_fx_rates ON fx_rates;
CREATE POLICY all_select_fx_rates ON fx_rates FOR SELECT TO meseid_owner_ctx, meseid_admin_ctx, meseid_system_ctx USING (true);
DROP POLICY IF EXISTS system_all_fx_rates ON fx_rates;
CREATE POLICY system_all_fx_rates ON fx_rates FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true);

GRANT SELECT ON free_quota_policies, credit_wallets, credit_topup_lots, credit_ledger, fx_rates TO meseid_owner_ctx;
GRANT SELECT, INSERT, UPDATE, DELETE ON free_quota_policies TO meseid_admin_ctx;
GRANT SELECT ON credit_wallets, credit_topup_lots, credit_ledger, fx_rates TO meseid_admin_ctx;
GRANT SELECT, INSERT, UPDATE, DELETE ON free_quota_policies, credit_wallets, credit_topup_lots, credit_ledger, fx_rates TO meseid_system_ctx;
