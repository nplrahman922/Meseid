-- =============================================================================
-- 07_seeds/02_billing_reference.sql
-- Master reference seed data: USD plans, multi-period prices, active USD
-- top-up packages, default free quota policy, and conservative baseline FX rate.
-- =============================================================================

-- 1. Plans (Gratis & Pro UMKM)
INSERT INTO plans (
  name, display_name, price, billing_period, quota_mode,
  daily_token_limit, monthly_token_limit, base_price_usd, monthly_credit_usd, features
)
VALUES
  (
    'gratis', 'Paket Gratis', 0.00, 'monthly', 'daily',
    10000, 0, 0.000000, 0.000000,
    '{"max_channels": 2, "priority_support": false, "mcp_enabled": false, "multimodal_enabled": false}'::jsonb
  ),
  (
    'pro', 'Paket Pro UMKM', 49000.00, 'monthly', 'monthly',
    0, 2000000, 5.000000, 2.000000,
    '{"max_channels": 2, "max_channels_expansion_limit": 5, "priority_support": true, "mcp_enabled": true, "multimodal_enabled": true}'::jsonb
  )
ON CONFLICT (name) DO UPDATE SET
  display_name = EXCLUDED.display_name,
  price = EXCLUDED.price,
  quota_mode = EXCLUDED.quota_mode,
  daily_token_limit = EXCLUDED.daily_token_limit,
  monthly_token_limit = EXCLUDED.monthly_token_limit,
  base_price_usd = EXCLUDED.base_price_usd,
  monthly_credit_usd = EXCLUDED.monthly_credit_usd,
  features = EXCLUDED.features,
  updated_at = now();

-- 2. Plan Prices (Monthly & Yearly with FX Reset Defaults)
INSERT INTO plan_prices (
  plan_id, billing_period, price, duration_days,
  base_price_usd, monthly_credit_usd, default_base_price_usd, default_monthly_credit_usd
)
SELECT p.id, v.period, v.fallback_idr, v.days, v.usd, v.included_usd, v.usd, v.included_usd
FROM plans p
CROSS JOIN LATERAL (
  VALUES
    ('gratis', 'monthly', 0.00, 30, 0.000000, 0.000000),
    ('pro', 'monthly', 93500.00, 30, 5.000000, 2.000000),
    ('pro', 'yearly', 930500.00, 365, 50.000000, 2.000000)
) AS v(plan_name, period, fallback_idr, days, usd, included_usd)
WHERE p.name = v.plan_name
ON CONFLICT (plan_id, billing_period) DO UPDATE SET
  duration_days = EXCLUDED.duration_days,
  base_price_usd = EXCLUDED.base_price_usd,
  monthly_credit_usd = EXCLUDED.monthly_credit_usd,
  default_base_price_usd = COALESCE(plan_prices.default_base_price_usd, EXCLUDED.default_base_price_usd),
  default_monthly_credit_usd = COALESCE(plan_prices.default_monthly_credit_usd, EXCLUDED.default_monthly_credit_usd),
  updated_at = now();

-- 3. USD Credit Top-Up Packages (Legacy inactive standard_topup removed)
INSERT INTO topup_packages (
  name, display_name, price, tokens, base_price_usd, credit_usd_amount,
  default_base_price_usd, default_credit_usd_amount,
  duration_days, allowed_payment_channels, is_active, display_order
)
VALUES
  ('credit_starter', 'Kredit AI Hemat ($3)', 56000.00, 1, 3.000000, 3.000000, 3.000000, 3.000000, 90, ARRAY['qris','gopay','shopeepay','other_qris'], true, 1),
  ('credit_standard', 'Kredit AI Standar ($5)', 93500.00, 1, 5.000000, 5.000000, 5.000000, 5.000000, 90, NULL, true, 2),
  ('credit_growth', 'Kredit AI Growth ($10 + Bonus $0.50)', 186500.00, 1, 10.000000, 10.500000, 10.000000, 10.500000, 90, NULL, true, 3),
  ('credit_scale', 'Kredit AI Scale ($25 + Bonus $2.00)', 466000.00, 1, 25.000000, 27.000000, 25.000000, 27.000000, 180, NULL, true, 4)
ON CONFLICT (name) DO UPDATE SET
  display_name = EXCLUDED.display_name,
  base_price_usd = EXCLUDED.base_price_usd,
  credit_usd_amount = EXCLUDED.credit_usd_amount,
  default_base_price_usd = COALESCE(topup_packages.default_base_price_usd, EXCLUDED.default_base_price_usd),
  default_credit_usd_amount = COALESCE(topup_packages.default_credit_usd_amount, EXCLUDED.default_credit_usd_amount),
  duration_days = EXCLUDED.duration_days,
  allowed_payment_channels = EXCLUDED.allowed_payment_channels,
  is_active = EXCLUDED.is_active,
  display_order = EXCLUDED.display_order,
  updated_at = now();

-- 4. Default Global Free Quota Policy
INSERT INTO free_quota_policies (
  policy_code, display_name, promo_label, scope_type,
  daily_credit_usd, weekly_credit_usd, reset_weekday,
  exhausted_behavior, is_unlimited, is_active, priority, notes
)
VALUES (
  'default_weekly_free',
  'Kuota Mingguan Standar Akun Gratis',
  NULL,
  'global',
  0.010000,
  0.035000,
  1,
  'pause_ai',
  false,
  true,
  0,
  'Default subsidi mingguan guardrail ($0.035/minggu, reset Senin 00:00 waktu usaha).'
)
ON CONFLICT (policy_code) DO NOTHING;

-- 5. Conservative Baseline USD/IDR FX Rate
INSERT INTO fx_rates (base_currency, quote_currency, rate, source, is_valid)
SELECT 'USD', 'IDR', 18273.2100, 'seed-baseline-2026-11', true
WHERE NOT EXISTS (SELECT 1 FROM fx_rates WHERE base_currency = 'USD' AND quote_currency = 'IDR');
