-- =============================================================================
-- migrations/005_proactive_followup.sql
-- Backward-compatible migration (Expand-and-Contract) for AI Proactive Follow-Up:
--   1. bot_configs.proactive_followup_config (Opt-in per-owner Pro settings)
--   2. proactive_followup_leads              (AI detected leads, drafts, schedules, RLS)
--   3. proactive_followup_events             (Audit log of lead transitions, RLS)
--   4. owner_mcp_tokens.allowed_domains      (Extend default with 'followup')
-- =============================================================================

-- 1. Opt-in configuration column on bot_configs
ALTER TABLE bot_configs
  ADD COLUMN IF NOT EXISTS proactive_followup_config jsonb NOT NULL
  DEFAULT '{"enabled":false,"inactivity_hours":6,"min_potential_score":65,"daily_send_limit":15,"notify_channel":"auto","custom_notify_recipient":null,"respect_operating_hours":true}'::jsonb;

COMMENT ON COLUMN bot_configs.proactive_followup_config IS
  'Konfigurasi AI Proactive Follow-Up (Khusus Pro): enabled, inactivity_hours, min_potential_score, daily_send_limit, notify_channel, custom_notify_recipient, respect_operating_hours.';

-- 2. Proactive Follow-Up Leads (Multi-Tenant Owner Isolated, RLS)
CREATE TABLE IF NOT EXISTS proactive_followup_leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  short_code text NOT NULL,
  channel text NOT NULL CHECK (channel IN ('whatsapp', 'telegram')),
  customer_sender_id text NOT NULL,
  customer_name text,
  customer_phone_masked text,
  last_customer_message_at timestamptz NOT NULL,
  last_message_seq bigint,
  potential_score integer NOT NULL DEFAULT 70 CHECK (potential_score BETWEEN 0 AND 100),
  potential_level text NOT NULL DEFAULT 'medium' CHECK (potential_level IN ('high', 'medium', 'low')),
  ai_summary text NOT NULL,
  ai_reason text,
  suggested_interval text NOT NULL DEFAULT '3_days' CHECK (suggested_interval IN ('3_days', '1_week', '1_month', 'now')),
  draft_message text NOT NULL,
  final_message text,
  selected_interval text CHECK (selected_interval IS NULL OR selected_interval IN ('3_days', '1_week', '1_month', 'now')),
  followup_round integer NOT NULL DEFAULT 1 CHECK (followup_round >= 1),
  status text NOT NULL DEFAULT 'pending_approval'
    CHECK (status IN (
      'pending_approval',
      'scheduled',
      'sending',
      'sent',
      'cancelled_replied',
      'dismissed',
      'converted',
      'failed'
    )),
  scheduled_send_at timestamptz,
  sent_at timestamptz,
  owner_notified_at timestamptz,
  owner_notify_channel text,
  owner_decision_source text
    CHECK (owner_decision_source IS NULL OR owner_decision_source IN ('dashboard', 'whatsapp', 'telegram', 'studio', 'mcp')),
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_proactive_followup_owner_short_code UNIQUE (owner_id, short_code)
);

CREATE INDEX IF NOT EXISTS idx_proactive_followup_owner_status
  ON proactive_followup_leads (owner_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_proactive_followup_owner_customer
  ON proactive_followup_leads (owner_id, channel, customer_sender_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_proactive_followup_due_dispatch
  ON proactive_followup_leads (scheduled_send_at ASC)
  WHERE status = 'scheduled';

CREATE INDEX IF NOT EXISTS idx_proactive_followup_unnotified
  ON proactive_followup_leads (created_at ASC)
  WHERE status = 'pending_approval' AND owner_notified_at IS NULL;

CALL util_apply_tenant_defaults('proactive_followup_leads'::regclass);
CALL util_create_owner_policy('proactive_followup_leads'::regclass);
REVOKE ALL ON proactive_followup_leads FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON proactive_followup_leads TO meseid_owner_ctx, meseid_system_ctx;

DROP POLICY IF EXISTS system_ctx_proactive_followup_leads ON proactive_followup_leads;
CREATE POLICY system_ctx_proactive_followup_leads
  ON proactive_followup_leads FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true);

-- 3. Audit Trail for Proactive Follow-Up Transitions (RLS)
CREATE TABLE IF NOT EXISTS proactive_followup_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  lead_id uuid NOT NULL REFERENCES proactive_followup_leads(id) ON DELETE CASCADE,
  event_type text NOT NULL CHECK (event_type IN (
    'detected',
    'owner_notified',
    'approved',
    'draft_edited',
    'sent',
    'cancelled_replied',
    'converted',
    'dismissed',
    'failed'
  )),
  actor_source text NOT NULL DEFAULT 'system',
  detail_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_proactive_followup_events_lead
  ON proactive_followup_events (lead_id, created_at DESC);

CALL util_apply_tenant_defaults('proactive_followup_events'::regclass);
CALL util_create_owner_policy('proactive_followup_events'::regclass);
REVOKE ALL ON proactive_followup_events FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON proactive_followup_events TO meseid_owner_ctx, meseid_system_ctx;

DROP POLICY IF EXISTS system_ctx_proactive_followup_events ON proactive_followup_events;
CREATE POLICY system_ctx_proactive_followup_events
  ON proactive_followup_events FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true);

-- 4. Extend MCP token defaults so full-access tokens seamlessly include 'followup'
ALTER TABLE owner_mcp_tokens
  ALTER COLUMN allowed_domains
  SET DEFAULT ARRAY['kb', 'persona', 'jam-operasional', 'kanal', 'followup']::text[];

UPDATE owner_mcp_tokens
SET allowed_domains = array_append(allowed_domains, 'followup')
WHERE is_active = true
  AND NOT ('followup' = ANY(allowed_domains))
  AND array_length(allowed_domains, 1) >= 4;
