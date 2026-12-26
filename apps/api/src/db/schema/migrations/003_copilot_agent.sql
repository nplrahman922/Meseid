-- =============================================================================
-- migrations/003_copilot_agent.sql
-- Idempotent migration for Meseid AI Copilot Sidebar (Pro-Only Owner Agent):
--   1. copilot_platform_config  (Admin-managed model, fallback, Pro limits & sandbox)
--   2. copilot_threads          (Per-owner ChatGPT-style conversation threads)
--   3. copilot_messages         (Per-thread messages, tool trace, token stats)
--   4. copilot_action_proposals (Human-in-the-loop staging + before/after Undo log)
--   5. token_usage_logs feature constraint extended with 'copilot'
-- =============================================================================

-- 1. Global Copilot Platform Config (Singleton id = 1, Pro-Only by System Rule)
CREATE TABLE IF NOT EXISTS copilot_platform_config (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  is_enabled boolean NOT NULL DEFAULT true,
  primary_provider_id uuid REFERENCES ai_providers(id) ON DELETE SET NULL,
  primary_model_id text,
  fallback_provider_id uuid REFERENCES ai_providers(id) ON DELETE SET NULL,
  fallback_model_id text,
  pro_daily_message_limit integer NOT NULL DEFAULT 200 CHECK (pro_daily_message_limit >= 0),
  max_tool_iterations smallint NOT NULL DEFAULT 4 CHECK (max_tool_iterations BETWEEN 1 AND 8),
  max_output_tokens integer NOT NULL DEFAULT 2048 CHECK (max_output_tokens BETWEEN 256 AND 8192),
  temperature numeric(3,2) NOT NULL DEFAULT 0.25 CHECK (temperature >= 0 AND temperature <= 2),
  proposal_ttl_minutes integer NOT NULL DEFAULT 15 CHECK (proposal_ttl_minutes BETWEEN 1 AND 120),
  last_tool_test_at timestamptz,
  last_tool_test_status text CHECK (last_tool_test_status IS NULL OR last_tool_test_status IN ('passed', 'failed')),
  last_tool_test_latency_ms integer CHECK (last_tool_test_latency_ms IS NULL OR last_tool_test_latency_ms >= 0),
  last_tool_test_error text,
  updated_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO copilot_platform_config (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

DROP TRIGGER IF EXISTS trg_copilot_platform_config_updated_at ON copilot_platform_config;
CREATE TRIGGER trg_copilot_platform_config_updated_at
  BEFORE UPDATE ON copilot_platform_config
  FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

ALTER TABLE copilot_platform_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE copilot_platform_config FORCE ROW LEVEL SECURITY;
REVOKE ALL ON copilot_platform_config FROM PUBLIC;
GRANT SELECT ON copilot_platform_config TO meseid_owner_ctx;
GRANT SELECT, INSERT, UPDATE ON copilot_platform_config TO meseid_admin_ctx;
GRANT SELECT, INSERT, UPDATE, DELETE ON copilot_platform_config TO meseid_system_ctx;

DROP POLICY IF EXISTS owner_select_copilot_platform_config ON copilot_platform_config;
CREATE POLICY owner_select_copilot_platform_config
  ON copilot_platform_config FOR SELECT TO meseid_owner_ctx USING (true);
DROP POLICY IF EXISTS admin_all_copilot_platform_config ON copilot_platform_config;
CREATE POLICY admin_all_copilot_platform_config
  ON copilot_platform_config FOR ALL TO meseid_admin_ctx USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS system_all_copilot_platform_config ON copilot_platform_config;
CREATE POLICY system_all_copilot_platform_config
  ON copilot_platform_config FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true);

-- 2. Copilot Threads (Multi-Tenant Owner Isolated)
CREATE TABLE IF NOT EXISTS copilot_threads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT 'Obrolan Baru',
  active_tab_hint text,
  last_domains text[] NOT NULL DEFAULT '{}'::text[],
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_copilot_threads_owner_updated
  ON copilot_threads (owner_id, updated_at DESC);

CALL util_apply_tenant_defaults('copilot_threads'::regclass);
CALL util_create_owner_policy('copilot_threads'::regclass);
REVOKE ALL ON copilot_threads FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON copilot_threads TO meseid_owner_ctx, meseid_system_ctx;

DROP POLICY IF EXISTS system_ctx_copilot_threads ON copilot_threads;
CREATE POLICY system_ctx_copilot_threads
  ON copilot_threads FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true);

-- 3. Copilot Messages (Per-Thread Conversation History)
CREATE TABLE IF NOT EXISTS copilot_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id uuid NOT NULL REFERENCES copilot_threads(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant', 'tool')),
  content text NOT NULL DEFAULT '',
  tool_steps_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  model_used text,
  prompt_tokens integer NOT NULL DEFAULT 0 CHECK (prompt_tokens >= 0),
  completion_tokens integer NOT NULL DEFAULT 0 CHECK (completion_tokens >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_copilot_messages_thread_created
  ON copilot_messages (thread_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_copilot_messages_owner_role_created
  ON copilot_messages (owner_id, role, created_at DESC);

CALL util_apply_tenant_defaults('copilot_messages'::regclass);
CALL util_create_owner_policy('copilot_messages'::regclass);
REVOKE ALL ON copilot_messages FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON copilot_messages TO meseid_owner_ctx, meseid_system_ctx;

DROP POLICY IF EXISTS system_ctx_copilot_messages ON copilot_messages;
CREATE POLICY system_ctx_copilot_messages
  ON copilot_messages FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true);

-- 4. Copilot Action Proposals (Human-in-the-Loop + Audit + Undo Snapshots)
CREATE TABLE IF NOT EXISTS copilot_action_proposals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id uuid NOT NULL REFERENCES copilot_threads(id) ON DELETE CASCADE,
  message_id uuid NOT NULL REFERENCES copilot_messages(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  tool_name text NOT NULL,
  target_domain text NOT NULL,
  operation_kind text NOT NULL CHECK (operation_kind IN ('create', 'update', 'delete')),
  summary_title text NOT NULL,
  diff_preview_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  args_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  before_snapshot_json jsonb,
  after_snapshot_json jsonb,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'applied', 'rejected', 'reverted', 'expired', 'failed')),
  error_message text,
  expires_at timestamptz NOT NULL,
  applied_at timestamptz,
  reverted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_copilot_proposals_owner_thread
  ON copilot_action_proposals (owner_id, thread_id, created_at DESC);

CALL util_apply_tenant_defaults('copilot_action_proposals'::regclass);
CALL util_create_owner_policy('copilot_action_proposals'::regclass);
REVOKE ALL ON copilot_action_proposals FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON copilot_action_proposals TO meseid_owner_ctx, meseid_system_ctx;

DROP POLICY IF EXISTS system_ctx_copilot_action_proposals ON copilot_action_proposals;
CREATE POLICY system_ctx_copilot_action_proposals
  ON copilot_action_proposals FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true);

-- 5. Extend token_usage_logs feature CHECK to include 'copilot'
ALTER TABLE token_usage_logs
  DROP CONSTRAINT IF EXISTS chk_token_usage_logs_feature;
ALTER TABLE token_usage_logs
  ADD CONSTRAINT chk_token_usage_logs_feature
  CHECK (feature IN (
    'chat', 'ocr', 'report', 'audio', 'guardrail',
    'moderation', 'behavior', 'simulate', 'translate', 'copilot'
  ));
