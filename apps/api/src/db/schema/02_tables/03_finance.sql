-- =============================================================================
-- 02_tables/03_finance.sql
-- Double-entry bookkeeping (SAK EMKM), subledgers, fixed assets, transaction
-- evidences, tax payments, Google Sheets MCP bindings, and audit log tables.
-- =============================================================================

-- 1. Default Accounts Template (Master COA per Business Type)
CREATE TABLE IF NOT EXISTS default_accounts_template (
  business_type text NOT NULL CHECK (business_type IN ('kuliner', 'toko', 'jasa', 'lainnya')),
  code text NOT NULL,
  name text NOT NULL,
  type text NOT NULL CHECK (type IN ('asset', 'liability', 'equity', 'revenue', 'expense')),
  normal_balance text NOT NULL CHECK (normal_balance IN ('debit', 'credit')),
  is_cash boolean NOT NULL DEFAULT false,
  PRIMARY KEY (business_type, code)
);

-- 2. Chart of Accounts (Per Owner)
CREATE TABLE IF NOT EXISTS accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  code text NOT NULL,
  name text NOT NULL,
  type text NOT NULL CHECK (type IN ('asset', 'liability', 'equity', 'revenue', 'expense')),
  normal_balance text NOT NULL CHECK (normal_balance IN ('debit', 'credit')),
  is_cash boolean NOT NULL DEFAULT false,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_accounts_owner_code UNIQUE (owner_id, code)
);

-- 3. Parties (Customers & Suppliers)
CREATE TABLE IF NOT EXISTS parties (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('customer', 'supplier')),
  name text NOT NULL,
  phone text,
  notes text,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 4. Jurnal Umum (Journal Header)
CREATE TABLE IF NOT EXISTS jurnal_umum (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  tx_date date NOT NULL DEFAULT CURRENT_DATE,
  description text NOT NULL,
  source text NOT NULL CHECK (source IN ('text', 'ocr', 'manual')),
  source_ref text,
  kind text NOT NULL DEFAULT 'normal' CHECK (kind IN ('normal', 'reversal')),
  reverses_journal_id uuid REFERENCES jurnal_umum(id) ON DELETE SET NULL,
  journal_number text,
  channel text NOT NULL DEFAULT 'dashboard',
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_jurnal_umum_channel CHECK (channel IN ('whatsapp', 'telegram', 'dashboard'))
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_jurnal_umum_reverses_journal_id
  ON jurnal_umum (reverses_journal_id)
  WHERE reverses_journal_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_jurnal_umum_owner_number
  ON jurnal_umum (owner_id, journal_number)
  WHERE journal_number IS NOT NULL;

-- 5. Jurnal Baris (Journal Lines - Single Source of Truth)
CREATE TABLE IF NOT EXISTS jurnal_baris (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  journal_id uuid NOT NULL REFERENCES jurnal_umum(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  debit numeric(18,2) NOT NULL DEFAULT 0.00,
  credit numeric(18,2) NOT NULL DEFAULT 0.00,
  memo text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_jurnal_baris_non_negative CHECK (debit >= 0 AND credit >= 0),
  CONSTRAINT chk_jurnal_baris_one_side CHECK (
    (debit > 0 AND credit = 0) OR (credit > 0 AND debit = 0)
  )
);

-- 6. Buku Pembantu (Payables & Receivables Subledger)
CREATE TABLE IF NOT EXISTS buku_pembantu (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  party_id uuid NOT NULL REFERENCES parties(id) ON DELETE CASCADE,
  journal_line_id uuid UNIQUE REFERENCES jurnal_baris(id) ON DELETE CASCADE,
  due_date date,
  amount numeric(18,2) NOT NULL CHECK (amount > 0),
  settled_amount numeric(18,2) NOT NULL DEFAULT 0.00 CHECK (settled_amount >= 0 AND settled_amount <= amount),
  status text NOT NULL DEFAULT 'unpaid' CHECK (status IN ('unpaid', 'partially_paid', 'paid', 'overdue', 'voided')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 7. Pending Actions (Two-Step Confirmation Staging)
CREATE TABLE IF NOT EXISTS pending_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  type text NOT NULL,
  payload jsonb NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'cancelled', 'expired')),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '15 minutes'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 8. Fixed Assets Register (Buku Aset Tetap)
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

-- 9. Transaction Evidences (Struk / Transfer / Invoice)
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
  verification_status text NOT NULL DEFAULT 'matched'
    CHECK (verification_status IN ('matched', 'mismatch', 'missing_receipt', 'verified_by_owner')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_transaction_evidences_journal_id
  ON transaction_evidences (journal_id);

-- 10. Finance Google Sheets MCP Bindings & Row Map
CREATE TABLE IF NOT EXISTS finance_sheet_bindings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  fiscal_year integer NOT NULL CHECK (fiscal_year BETWEEN 2020 AND 2100),
  drive_root_folder_id text,
  sheet_01_id text,
  sheet_02_id text,
  sheet_03_id text,
  sheet_04_id text,
  export_folder_id text,
  binding_status text NOT NULL DEFAULT 'uninitialized'
    CHECK (binding_status IN ('uninitialized', 'connected', 'schema_corrupted', 'missing_or_trashed', 'sync_error')),
  last_error text,
  last_synced_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_finance_sheet_bindings_owner_year UNIQUE (owner_id, fiscal_year)
);

CREATE TABLE IF NOT EXISTS finance_sheet_row_map (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  entity_type text NOT NULL
    CHECK (entity_type IN ('journal_line', 'cash_entry', 'evidence', 'payable', 'receivable', 'asset')),
  entity_id uuid NOT NULL,
  journal_id uuid REFERENCES jurnal_umum(id) ON DELETE CASCADE,
  ref_code text,
  spreadsheet_id text NOT NULL,
  sheet_id integer NOT NULL,
  sheet_name text NOT NULL,
  last_known_row integer NOT NULL CHECK (last_known_row >= 1),
  row_checksum text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_finance_sheet_row_map_target
    UNIQUE (owner_id, entity_type, entity_id, spreadsheet_id, sheet_name)
);

CREATE INDEX IF NOT EXISTS idx_finance_sheet_row_map_journal
  ON finance_sheet_row_map (owner_id, journal_id)
  WHERE journal_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_finance_sheet_row_map_ref_code
  ON finance_sheet_row_map (owner_id, ref_code)
  WHERE ref_code IS NOT NULL;

-- 11. Finance Tax Payments (PP 55/2022 & NTPN)
CREATE TABLE IF NOT EXISTS finance_tax_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  tax_year integer NOT NULL CHECK (tax_year BETWEEN 2020 AND 2100),
  month_no integer NOT NULL CHECK (month_no BETWEEN 1 AND 12),
  payment_status text NOT NULL DEFAULT 'unpaid'
    CHECK (payment_status IN ('unpaid', 'paid', 'exempt_under_500m')),
  ntpn_code text,
  paid_amount numeric(18,2) CHECK (paid_amount IS NULL OR paid_amount >= 0),
  paid_at date,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_finance_tax_payments_owner_period UNIQUE (owner_id, tax_year, month_no)
);

-- 12. Append-Only Finance Audit Log
CREATE TABLE IF NOT EXISTS audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid REFERENCES owners(id) ON DELETE CASCADE,
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  action text NOT NULL,
  table_name text NOT NULL,
  record_id uuid,
  details jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_log_owner_id ON audit_log (owner_id);
