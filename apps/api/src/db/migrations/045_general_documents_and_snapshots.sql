-- Migration: 045_general_documents_and_snapshots.sql
-- Description: Skema snapshot JSON kanonik & riwayat diff untuk dokumen bisnis umum (invoice, quotation, receipt, inbound).

ALTER TABLE documents
  DROP CONSTRAINT IF EXISTS documents_kind_check;

ALTER TABLE documents
  ADD CONSTRAINT documents_kind_check
  CHECK (kind IN ('laporan', 'struk', 'lainnya', 'invoice', 'quotation', 'receipt', 'inbound'));

ALTER TABLE documents
  ADD COLUMN IF NOT EXISTS template_key text,
  ADD COLUMN IF NOT EXISTS snapshot_json jsonb;

ALTER TABLE document_versions
  ADD COLUMN IF NOT EXISTS snapshot_json jsonb,
  ADD COLUMN IF NOT EXISTS diff_summary jsonb,
  ADD COLUMN IF NOT EXISTS change_note text;

CREATE INDEX IF NOT EXISTS idx_documents_owner_kind_updated
  ON documents (owner_id, kind, updated_at DESC);
