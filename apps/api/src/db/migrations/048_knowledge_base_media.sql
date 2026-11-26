-- Migration: 048_knowledge_base_media.sql
-- Description: Lampiran media gambar opsional untuk entri Knowledge Base (AI-first attachment + multi-tenant RLS).

CREATE TABLE IF NOT EXISTS knowledge_base_media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  kb_id uuid NOT NULL REFERENCES knowledge_base(id) ON DELETE CASCADE,
  file_name text NOT NULL,
  mime_type text NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp')),
  storage_key text NOT NULL,
  byte_size integer NOT NULL CHECK (byte_size > 0 AND byte_size <= 5242880),
  alt_description text,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_kb_media_owner_kb
  ON knowledge_base_media (owner_id, kb_id, sort_order ASC, created_at ASC);

CALL util_apply_tenant_defaults('knowledge_base_media'::regclass);
CALL util_create_owner_policy('knowledge_base_media'::regclass);

DROP POLICY IF EXISTS system_ctx_knowledge_base_media ON knowledge_base_media;
CREATE POLICY system_ctx_knowledge_base_media ON knowledge_base_media
  FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true);

GRANT SELECT, INSERT, UPDATE, DELETE ON knowledge_base_media TO meseid_owner_ctx;
GRANT SELECT, INSERT, UPDATE, DELETE ON knowledge_base_media TO meseid_system_ctx;
