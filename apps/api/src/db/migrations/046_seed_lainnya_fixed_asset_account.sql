-- Migration: 046_seed_lainnya_fixed_asset_account.sql
-- Description: Ensure business_type 'lainnya' includes 1201 (Peralatan & Aset Tetap) and backfill existing owners missing 1201.

INSERT INTO default_accounts_template (business_type, code, name, type, normal_balance, is_cash)
VALUES ('lainnya', '1201', 'Peralatan & Aset Tetap', 'asset', 'debit', false)
ON CONFLICT (business_type, code) DO NOTHING;

INSERT INTO accounts (owner_id, code, name, type, normal_balance, is_cash, active)
SELECT o.id, '1201', 'Peralatan & Aset Tetap', 'asset', 'debit', false, true
FROM owners o
WHERE NOT EXISTS (
  SELECT 1 FROM accounts a WHERE a.owner_id = o.id AND a.code = '1201'
)
ON CONFLICT (owner_id, code) DO NOTHING;
