-- Migration 060: Dukungan Edit Harga Paket (Manual IDR / Custom USD) + Reset ke Mode Otomatis FX Oracle
-- Menyimpan nilai default baseline agar Admin dapat mereset harga kapan saja ke kalkulasi FX Oracle otomatis.

ALTER TABLE plan_prices
  ADD COLUMN IF NOT EXISTS manual_price_idr numeric(18,2) DEFAULT NULL CHECK (manual_price_idr IS NULL OR manual_price_idr >= 0),
  ADD COLUMN IF NOT EXISTS default_base_price_usd numeric(18,6),
  ADD COLUMN IF NOT EXISTS default_monthly_credit_usd numeric(18,6);

UPDATE plan_prices
SET default_base_price_usd = COALESCE(default_base_price_usd, base_price_usd),
    default_monthly_credit_usd = COALESCE(default_monthly_credit_usd, monthly_credit_usd)
WHERE default_base_price_usd IS NULL OR default_monthly_credit_usd IS NULL;

ALTER TABLE topup_packages
  ADD COLUMN IF NOT EXISTS manual_price_idr numeric(18,2) DEFAULT NULL CHECK (manual_price_idr IS NULL OR manual_price_idr > 0),
  ADD COLUMN IF NOT EXISTS default_base_price_usd numeric(18,6),
  ADD COLUMN IF NOT EXISTS default_credit_usd_amount numeric(18,6);

UPDATE topup_packages
SET default_base_price_usd = COALESCE(default_base_price_usd, base_price_usd),
    default_credit_usd_amount = COALESCE(default_credit_usd_amount, credit_usd_amount)
WHERE default_base_price_usd IS NULL OR default_credit_usd_amount IS NULL;

GRANT SELECT, UPDATE ON plan_prices TO meseid_admin_ctx, meseid_system_ctx;
GRANT SELECT, UPDATE ON topup_packages TO meseid_admin_ctx, meseid_system_ctx;
GRANT SELECT, UPDATE ON plans TO meseid_admin_ctx, meseid_system_ctx;

DROP POLICY IF EXISTS admin_update_plans ON plans;
CREATE POLICY admin_update_plans
  ON plans
  FOR UPDATE
  TO meseid_admin_ctx
  USING (true)
  WITH CHECK (true);
