-- Migration: 042_finance_mcp_bindings_and_row_map.sql
-- Description: Fase 0 MCP Dokumen — tabel binding workspace Google Sheets/Drive per tahun buku,
--              peta pelacakan baris/sel (finance_sheet_row_map), dan status sinkronisasi arsip documents.

-- 1. Pemetaan Spreadsheet 01-04 & Folder Arsip 05 per Owner & Tahun Buku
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
  binding_status text NOT NULL DEFAULT 'uninitialized' CHECK (
    binding_status IN ('uninitialized', 'connected', 'schema_corrupted', 'missing_or_trashed', 'sync_error')
  ),
  last_error text,
  last_synced_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_finance_sheet_bindings_owner_year UNIQUE (owner_id, fiscal_year)
);

-- 2. Peta Pelacakan Baris & Checksum (3-Layer Row Tracking)
CREATE TABLE IF NOT EXISTS finance_sheet_row_map (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  entity_type text NOT NULL CHECK (
    entity_type IN ('journal_line', 'cash_entry', 'evidence', 'payable', 'receivable', 'asset')
  ),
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
  CONSTRAINT uq_finance_sheet_row_map_target UNIQUE (owner_id, entity_type, entity_id, spreadsheet_id, sheet_name)
);

CREATE INDEX IF NOT EXISTS idx_finance_sheet_row_map_journal
  ON finance_sheet_row_map (owner_id, journal_id)
  WHERE journal_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_finance_sheet_row_map_ref_code
  ON finance_sheet_row_map (owner_id, ref_code)
  WHERE ref_code IS NOT NULL;

-- 3. Perluas tabel documents untuk melacak periode & kesegaran arsip laporan (v1/v2/outdated)
ALTER TABLE documents
  ADD COLUMN IF NOT EXISTS period_start date,
  ADD COLUMN IF NOT EXISTS period_end date,
  ADD COLUMN IF NOT EXISTS sync_status text NOT NULL DEFAULT 'current';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_documents_period_range'
  ) THEN
    ALTER TABLE documents
      ADD CONSTRAINT chk_documents_period_range
      CHECK (period_start IS NULL OR period_end IS NULL OR period_end >= period_start);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_documents_sync_status'
  ) THEN
    ALTER TABLE documents
      ADD CONSTRAINT chk_documents_sync_status
      CHECK (sync_status IN ('current', 'outdated'));
  END IF;
END;
$$;

-- 4. Terapkan Tenant Defaults, RLS Multi-Tenant, & Grants
DO $$
DECLARE
  t regclass;
BEGIN
  FOR t IN SELECT unnest(ARRAY[
    'finance_sheet_bindings'::regclass,
    'finance_sheet_row_map'::regclass
  ]) LOOP
    CALL util_apply_tenant_defaults(t);
    CALL util_create_owner_policy(t);
  END LOOP;
END;
$$;

DROP POLICY IF EXISTS system_ctx_finance_sheet_bindings ON finance_sheet_bindings;
CREATE POLICY system_ctx_finance_sheet_bindings ON finance_sheet_bindings
  FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS system_ctx_finance_sheet_row_map ON finance_sheet_row_map;
CREATE POLICY system_ctx_finance_sheet_row_map ON finance_sheet_row_map
  FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true);

GRANT SELECT, INSERT, UPDATE, DELETE ON finance_sheet_bindings, finance_sheet_row_map TO meseid_owner_ctx;
GRANT SELECT, INSERT, UPDATE, DELETE ON finance_sheet_bindings, finance_sheet_row_map TO meseid_system_ctx;
