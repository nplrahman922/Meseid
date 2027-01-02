-- =============================================================================
-- migrations/007_sub_personas.sql
-- Backward-compatible migration (Expand-and-Contract) for Hierarchical
-- Sub-Personas (2 Absolute Roots: assistant / Owner & admin / Admin Toko),
-- Exclusive/Inherited KB & Live Sheet Scoping, and Factor Tree Assignment.
-- =============================================================================

-- 1. Sub-Personas Table (Multi-Tenant Owner Isolated, RLS)
CREATE TABLE IF NOT EXISTS sub_personas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  parent_persona text NOT NULL CHECK (parent_persona IN ('assistant', 'admin')),
  parent_sub_persona_id uuid REFERENCES sub_personas(id) ON DELETE SET NULL,
  name text NOT NULL,
  description text,
  bot_name_override text,
  speaking_styles jsonb NOT NULL DEFAULT '[]'::jsonb,
  custom_rules jsonb NOT NULL DEFAULT '[]'::jsonb,
  compiled_persona_prompt text,
  language_override text,
  kb_inheritance_mode text NOT NULL DEFAULT 'inherit_plus_custom'
    CHECK (kb_inheritance_mode IN ('inherit_plus_custom', 'custom_only')),
  override_multi_bubble boolean,
  override_operating_hours boolean,
  override_finance_mcp boolean,
  override_booking boolean,
  override_followup boolean,
  override_moderation boolean,
  scope_mode text NOT NULL DEFAULT 'inherit'
    CHECK (scope_mode IN ('inherit', 'business_only', 'flexible_general')),
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_sub_personas_owner_parent_name UNIQUE (owner_id, parent_persona, name),
  CONSTRAINT chk_sub_personas_admin_no_finance
    CHECK (parent_persona = 'assistant' OR COALESCE(override_finance_mcp, false) = false)
);

CREATE INDEX IF NOT EXISTS idx_sub_personas_owner_parent
  ON sub_personas (owner_id, parent_persona, sort_order ASC, created_at ASC);

CALL util_apply_tenant_defaults('sub_personas'::regclass);
CALL util_create_owner_policy('sub_personas'::regclass);
REVOKE ALL ON sub_personas FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON sub_personas TO meseid_owner_ctx, meseid_system_ctx;

DROP POLICY IF EXISTS system_ctx_sub_personas ON sub_personas;
CREATE POLICY system_ctx_sub_personas
  ON sub_personas FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true);

-- 2. Many-to-Many Links: Sub-Persona <-> Knowledge Base Entries
CREATE TABLE IF NOT EXISTS sub_persona_kb_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  sub_persona_id uuid NOT NULL REFERENCES sub_personas(id) ON DELETE CASCADE,
  kb_id uuid NOT NULL REFERENCES knowledge_base(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_sub_persona_kb_link UNIQUE (sub_persona_id, kb_id)
);

CREATE INDEX IF NOT EXISTS idx_sub_persona_kb_links_owner_sub
  ON sub_persona_kb_links (owner_id, sub_persona_id);
CREATE INDEX IF NOT EXISTS idx_sub_persona_kb_links_owner_kb
  ON sub_persona_kb_links (owner_id, kb_id);

CALL util_apply_tenant_defaults('sub_persona_kb_links'::regclass);
CALL util_create_owner_policy('sub_persona_kb_links'::regclass);
REVOKE ALL ON sub_persona_kb_links FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON sub_persona_kb_links TO meseid_owner_ctx, meseid_system_ctx;

DROP POLICY IF EXISTS system_ctx_sub_persona_kb_links ON sub_persona_kb_links;
CREATE POLICY system_ctx_sub_persona_kb_links
  ON sub_persona_kb_links FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true);

-- 3. Many-to-Many Links: Sub-Persona <-> Live Spreadsheet Sources
CREATE TABLE IF NOT EXISTS sub_persona_sheet_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  sub_persona_id uuid NOT NULL REFERENCES sub_personas(id) ON DELETE CASCADE,
  sheet_source_id uuid NOT NULL REFERENCES kb_sheet_sources(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_sub_persona_sheet_link UNIQUE (sub_persona_id, sheet_source_id)
);

CREATE INDEX IF NOT EXISTS idx_sub_persona_sheet_links_owner_sub
  ON sub_persona_sheet_links (owner_id, sub_persona_id);
CREATE INDEX IF NOT EXISTS idx_sub_persona_sheet_links_owner_sheet
  ON sub_persona_sheet_links (owner_id, sheet_source_id);

CALL util_apply_tenant_defaults('sub_persona_sheet_links'::regclass);
CALL util_create_owner_policy('sub_persona_sheet_links'::regclass);
REVOKE ALL ON sub_persona_sheet_links FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON sub_persona_sheet_links TO meseid_owner_ctx, meseid_system_ctx;

DROP POLICY IF EXISTS system_ctx_sub_persona_sheet_links ON sub_persona_sheet_links;
CREATE POLICY system_ctx_sub_persona_sheet_links
  ON sub_persona_sheet_links FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true);

-- 4. Expand Existing Tables (100% Backward-Compatible Defaults)
ALTER TABLE knowledge_base
  ADD COLUMN IF NOT EXISTS visibility_scope text NOT NULL DEFAULT 'root';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_knowledge_base_visibility_scope'
  ) THEN
    ALTER TABLE knowledge_base
      ADD CONSTRAINT chk_knowledge_base_visibility_scope
      CHECK (visibility_scope IN ('root', 'sub_persona_only'));
  END IF;
END $$;

ALTER TABLE kb_sheet_sources
  ADD COLUMN IF NOT EXISTS visibility_scope text NOT NULL DEFAULT 'root';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_kb_sheet_sources_visibility_scope'
  ) THEN
    ALTER TABLE kb_sheet_sources
      ADD CONSTRAINT chk_kb_sheet_sources_visibility_scope
      CHECK (visibility_scope IN ('root', 'sub_persona_only'));
  END IF;
END $$;

ALTER TABLE channel_access_rules
  ADD COLUMN IF NOT EXISTS sub_persona_id uuid REFERENCES sub_personas(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_channel_access_sub_persona
  ON channel_access_rules (owner_id, sub_persona_id)
  WHERE sub_persona_id IS NOT NULL;
