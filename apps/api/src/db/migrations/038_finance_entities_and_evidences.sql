-- Migration: 038_finance_entities_and_evidences.sql
-- Description: Complete accounting schema for fixed assets, transaction evidences, owner tax profile,
--              depreciation accounts, and human-readable sequential journal numbers.

-- 1. Extend owners table with business address, city, NPWP, and tax profile (for formal PDF & SPT Helper)
ALTER TABLE owners ADD COLUMN IF NOT EXISTS business_address text;
ALTER TABLE owners ADD COLUMN IF NOT EXISTS city text;
ALTER TABLE owners ADD COLUMN IF NOT EXISTS npwp text;
ALTER TABLE owners ADD COLUMN IF NOT EXISTS taxpayer_type text NOT NULL DEFAULT 'umkm_pp55_final';
ALTER TABLE owners ADD COLUMN IF NOT EXISTS fiscal_year_start_month integer NOT NULL DEFAULT 1;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_owners_taxpayer_type'
  ) THEN
    ALTER TABLE owners ADD CONSTRAINT chk_owners_taxpayer_type
      CHECK (taxpayer_type IN ('umkm_pp55_final', 'orang_pribadi_norma', 'badan_pembukuan_umum'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_owners_fiscal_year_start_month'
  ) THEN
    ALTER TABLE owners ADD CONSTRAINT chk_owners_fiscal_year_start_month
      CHECK (fiscal_year_start_month BETWEEN 1 AND 12);
  END IF;
END;
$$;

-- 2. Seed Accumulated Depreciation & Depreciation Expense accounts into SAK EMKM templates
INSERT INTO default_accounts_template (business_type, code, name, type, normal_balance, is_cash)
VALUES
  ('kuliner', '1291', 'Akumulasi Penyusutan Peralatan', 'asset', 'credit', false),
  ('kuliner', '6105', 'Beban Penyusutan Peralatan', 'expense', 'debit', false),
  ('toko',    '1291', 'Akumulasi Penyusutan Perlengkapan', 'asset', 'credit', false),
  ('toko',    '6105', 'Beban Penyusutan Perlengkapan', 'expense', 'debit', false),
  ('jasa',    '1291', 'Akumulasi Penyusutan Peralatan Jasa', 'asset', 'credit', false),
  ('jasa',    '6105', 'Beban Penyusutan Peralatan Jasa', 'expense', 'debit', false),
  ('lainnya', '1291', 'Akumulasi Penyusutan Aset Tetap', 'asset', 'credit', false),
  ('lainnya', '6105', 'Beban Penyusutan Aset Tetap', 'expense', 'debit', false)
ON CONFLICT (business_type, code) DO NOTHING;

-- Backfill newly added default accounts to existing owners
INSERT INTO accounts (owner_id, code, name, type, normal_balance, is_cash, active)
SELECT o.id, t.code, t.name, t.type, t.normal_balance, t.is_cash, true
FROM owners o
JOIN default_accounts_template t
  ON t.business_type = CASE
    WHEN o.business_type IN ('kuliner', 'toko', 'jasa', 'lainnya') THEN o.business_type
    ELSE 'lainnya'
  END
WHERE t.code IN ('1291', '6105')
ON CONFLICT (owner_id, code) DO NOTHING;

-- 3. Add sequential journal_number & origin channel to jurnal_umum
ALTER TABLE jurnal_umum ADD COLUMN IF NOT EXISTS journal_number text;
ALTER TABLE jurnal_umum ADD COLUMN IF NOT EXISTS channel text NOT NULL DEFAULT 'dashboard';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_jurnal_umum_channel'
  ) THEN
    ALTER TABLE jurnal_umum ADD CONSTRAINT chk_jurnal_umum_channel
      CHECK (channel IN ('whatsapp', 'telegram', 'dashboard'));
  END IF;
END;
$$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_jurnal_umum_owner_number
  ON jurnal_umum (owner_id, journal_number)
  WHERE journal_number IS NOT NULL;

-- Backfill journal_number for existing journals (runs as table owner inside migration)
WITH numbered AS (
  SELECT id,
         'JU-' || to_char(tx_date, 'YYYYMM') || '-' ||
         lpad(ROW_NUMBER() OVER (PARTITION BY owner_id, to_char(tx_date, 'YYYYMM') ORDER BY tx_date, created_at, id)::text, 4, '0') AS jnum
  FROM jurnal_umum
  WHERE journal_number IS NULL
)
UPDATE jurnal_umum ju
SET journal_number = numbered.jnum
FROM numbered
WHERE ju.id = numbered.id;

CREATE OR REPLACE FUNCTION trigger_set_jurnal_umum_number()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_ym text;
  v_max_seq integer;
BEGIN
  IF NEW.journal_number IS NULL OR trim(NEW.journal_number) = '' THEN
    v_ym := to_char(COALESCE(NEW.tx_date, CURRENT_DATE), 'YYYYMM');
    PERFORM pg_advisory_xact_lock(hashtext('ju_num:' || NEW.owner_id::text || ':' || v_ym));

    SELECT COALESCE(
      MAX(NULLIF(substring(journal_number FROM '([0-9]+)$'), '')::integer),
      0
    ) INTO v_max_seq
    FROM jurnal_umum
    WHERE owner_id = NEW.owner_id
      AND journal_number LIKE ('JU-' || v_ym || '-%');

    NEW.journal_number := 'JU-' || v_ym || '-' || lpad((v_max_seq + 1)::text, 4, '0');
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_set_jurnal_umum_number ON jurnal_umum;
CREATE TRIGGER trg_set_jurnal_umum_number
BEFORE INSERT ON jurnal_umum
FOR EACH ROW
EXECUTE FUNCTION trigger_set_jurnal_umum_number();

-- 4. Fixed Assets Register (Buku Aset Tetap)
CREATE TABLE IF NOT EXISTS fixed_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  asset_code text NOT NULL,
  asset_name text NOT NULL,
  category text NOT NULL DEFAULT 'Peralatan',
  acquisition_date date NOT NULL,
  acquisition_cost numeric(18,2) NOT NULL CHECK (acquisition_cost > 0),
  residual_value numeric(18,2) NOT NULL DEFAULT 0.00 CHECK (residual_value >= 0 AND residual_value <= acquisition_cost),
  useful_life_months integer NOT NULL DEFAULT 48 CHECK (useful_life_months > 0),
  depreciation_method text NOT NULL DEFAULT 'straight_line' CHECK (depreciation_method IN ('straight_line', 'none')),
  purchase_journal_id uuid REFERENCES jurnal_umum(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'sold', 'disposed')),
  disposal_date date,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_fixed_assets_owner_code UNIQUE (owner_id, asset_code),
  CONSTRAINT chk_fixed_assets_disposal_date CHECK (disposal_date IS NULL OR disposal_date >= acquisition_date)
);

-- 5. Transaction Evidences (Manajemen Bukti Transaksi / Struk / Transfer)
CREATE TABLE IF NOT EXISTS transaction_evidences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  journal_id uuid NOT NULL REFERENCES jurnal_umum(id) ON DELETE CASCADE,
  document_id uuid REFERENCES documents(id) ON DELETE SET NULL,
  evidence_type text NOT NULL CHECK (evidence_type IN ('receipt_photo', 'transfer_slip', 'invoice_pdf', 'manual_note')),
  channel text NOT NULL DEFAULT 'dashboard' CHECK (channel IN ('whatsapp', 'telegram', 'dashboard')),
  merchant_name text,
  receipt_no text,
  receipt_date date,
  receipt_amount numeric(18,2) CHECK (receipt_amount IS NULL OR receipt_amount >= 0),
  ocr_confidence numeric(5,2) CHECK (ocr_confidence IS NULL OR (ocr_confidence >= 0 AND ocr_confidence <= 100)),
  verification_status text NOT NULL DEFAULT 'matched' CHECK (
    verification_status IN ('matched', 'mismatch', 'missing_receipt', 'verified_by_owner')
  ),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_transaction_evidences_journal_id
  ON transaction_evidences (journal_id);

-- 6. Apply Tenant Defaults, RLS Policies, & Least-Privilege Grants
DO $$
DECLARE
  t regclass;
BEGIN
  FOR t IN SELECT unnest(ARRAY[
    'fixed_assets'::regclass,
    'transaction_evidences'::regclass
  ]) LOOP
    CALL util_apply_tenant_defaults(t);
    CALL util_create_owner_policy(t);
  END LOOP;
END;
$$;

GRANT SELECT, INSERT, UPDATE, DELETE ON fixed_assets, transaction_evidences TO meseid_owner_ctx;
