-- =============================================================================
-- migrations/004_meseid_mcp_server.sql
-- Backward-compatible migration (Expand-and-Contract) for Meseid Remote MCP Server:
--   1. owner_mcp_tokens         (Per-owner Personal MCP API Tokens, SHA-256 hashed, RLS)
--   2. copilot_action_proposals (Add nullable thread_id/message_id + source & mcp_token_id)
-- =============================================================================

-- 1. Personal MCP API Tokens (Multi-Tenant Owner Isolated, Pro-Only)
CREATE TABLE IF NOT EXISTS owner_mcp_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL,
  token_prefix text NOT NULL,
  token_hash text NOT NULL UNIQUE,
  execution_mode text NOT NULL DEFAULT 'direct_with_undo'
    CHECK (execution_mode IN ('direct_with_undo', 'review_first')),
  allow_sensitive_actions boolean NOT NULL DEFAULT false,
  allowed_domains text[] NOT NULL DEFAULT ARRAY['kb', 'persona', 'jam-operasional', 'kanal']::text[],
  is_active boolean NOT NULL DEFAULT true,
  last_used_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_owner_mcp_tokens_owner_active
  ON owner_mcp_tokens (owner_id, is_active, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_owner_mcp_tokens_hash
  ON owner_mcp_tokens (token_hash)
  WHERE is_active = true;

CALL util_apply_tenant_defaults('owner_mcp_tokens'::regclass);
CALL util_create_owner_policy('owner_mcp_tokens'::regclass);
REVOKE ALL ON owner_mcp_tokens FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON owner_mcp_tokens TO meseid_owner_ctx, meseid_system_ctx;

DROP POLICY IF EXISTS system_ctx_owner_mcp_tokens ON owner_mcp_tokens;
CREATE POLICY system_ctx_owner_mcp_tokens
  ON owner_mcp_tokens FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true);

-- 2. Extend copilot_action_proposals to record MCP Server mutations (Direct + Undo & Review)
ALTER TABLE copilot_action_proposals
  ALTER COLUMN thread_id DROP NOT NULL;

ALTER TABLE copilot_action_proposals
  ALTER COLUMN message_id DROP NOT NULL;

ALTER TABLE copilot_action_proposals
  ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'copilot_ui';

ALTER TABLE copilot_action_proposals
  DROP CONSTRAINT IF EXISTS chk_copilot_proposals_source;

ALTER TABLE copilot_action_proposals
  ADD CONSTRAINT chk_copilot_proposals_source
  CHECK (source IN ('copilot_ui', 'studio_ui', 'mcp_server'));

ALTER TABLE copilot_action_proposals
  ADD COLUMN IF NOT EXISTS mcp_token_id uuid REFERENCES owner_mcp_tokens(id) ON DELETE SET NULL;

ALTER TABLE copilot_action_proposals
  ADD COLUMN IF NOT EXISTS mcp_token_name text;

CREATE INDEX IF NOT EXISTS idx_copilot_proposals_owner_created
  ON copilot_action_proposals (owner_id, created_at DESC);
