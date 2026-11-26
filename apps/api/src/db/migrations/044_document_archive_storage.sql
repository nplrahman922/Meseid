-- Migration: 044_document_archive_storage.sql
-- Description: Fase 4 MCP Dokumen — pelacakan granularitas laporan & path penyimpanan lokal per versi (v1/v2/v3).

ALTER TABLE documents
  ADD COLUMN IF NOT EXISTS period_granularity text,
  ADD COLUMN IF NOT EXISTS report_scope text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_documents_period_granularity'
  ) THEN
    ALTER TABLE documents
      ADD CONSTRAINT chk_documents_period_granularity
      CHECK (
        period_granularity IS NULL OR
        period_granularity IN ('daily', 'weekly', 'monthly', 'annual')
      );
  END IF;
END;
$$;

ALTER TABLE document_versions
  ADD COLUMN IF NOT EXISTS local_storage_key text,
  ADD COLUMN IF NOT EXISTS mime text,
  ADD COLUMN IF NOT EXISTS file_name text,
  ADD COLUMN IF NOT EXISTS byte_size integer;
