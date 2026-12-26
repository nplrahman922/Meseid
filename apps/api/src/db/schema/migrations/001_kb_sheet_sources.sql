-- =============================================================================
-- Incremental Migration 001: Live Spreadsheet Knowledge Base (`kb_sheet_sources`)
-- Idempotent for both existing production databases and fresh schema installs.
-- =============================================================================

CREATE TABLE IF NOT EXISTS kb_sheet_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  category text NOT NULL DEFAULT 'Data Langsung',
  title text NOT NULL,
  source_mode text NOT NULL CHECK (source_mode IN ('google_drive', 'public_url')),
  spreadsheet_id text NOT NULL,
  spreadsheet_url text,
  sheet_name text NOT NULL,
  sheet_gid text,
  header_row_index integer NOT NULL DEFAULT 1 CHECK (header_row_index >= 1 AND header_row_index <= 20),
  available_columns jsonb NOT NULL DEFAULT '[]'::jsonb,
  selected_columns jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_internal boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  ai_instructions text,
  sync_ttl_seconds integer NOT NULL DEFAULT 180 CHECK (sync_ttl_seconds >= 60 AND sync_ttl_seconds <= 86400),
  row_count integer NOT NULL DEFAULT 0,
  snapshot_rows jsonb NOT NULL DEFAULT '[]'::jsonb,
  snapshot_text text NOT NULL DEFAULT '',
  sync_status text NOT NULL DEFAULT 'pending' CHECK (sync_status IN ('pending', 'synced', 'error')),
  last_synced_at timestamptz,
  last_sync_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_kb_sheet_sources_owner_active
  ON kb_sheet_sources (owner_id, is_active, is_internal, created_at ASC);

CALL util_apply_tenant_defaults('kb_sheet_sources'::regclass);
CALL util_create_owner_policy('kb_sheet_sources'::regclass);

DROP POLICY IF EXISTS system_ctx_kb_sheet_sources ON kb_sheet_sources;
CREATE POLICY system_ctx_kb_sheet_sources ON kb_sheet_sources
  FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true);

GRANT SELECT, INSERT, UPDATE, DELETE ON kb_sheet_sources TO meseid_owner_ctx, meseid_system_ctx;
