-- Migration: 032_create_moderation_violation_tracking.sql
-- Keterangan: Pencatatan pelanggaran moderasi & akumulasi strike warning per owner_id (multi-tenant RLS).
--             Pemblokiran tetap manual sepenuhnya oleh Owner melalui aplikasi.

CREATE TABLE IF NOT EXISTS moderation_sender_strikes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  channel text NOT NULL CHECK (channel IN ('whatsapp', 'telegram')),
  chat_id text NOT NULL,
  chat_title text,
  sender_id text NOT NULL,
  sender_name text,
  warning_count integer NOT NULL DEFAULT 1,
  last_category text CHECK (last_category IN ('sara', 'profanity', 'spam', 'custom')),
  last_matched_word text,
  last_violation_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_moderation_strike_owner_chat_sender UNIQUE (owner_id, channel, chat_id, sender_id)
);

CREATE INDEX IF NOT EXISTS idx_moderation_strikes_owner_rank
  ON moderation_sender_strikes (owner_id, warning_count DESC, last_violation_at DESC);

CREATE INDEX IF NOT EXISTS idx_moderation_strikes_owner_chat
  ON moderation_sender_strikes (owner_id, channel, chat_id);

CREATE TABLE IF NOT EXISTS moderation_violation_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  channel text NOT NULL CHECK (channel IN ('whatsapp', 'telegram')),
  chat_id text NOT NULL,
  chat_title text,
  sender_id text NOT NULL,
  sender_name text,
  category text NOT NULL CHECK (category IN ('sara', 'profanity', 'spam', 'custom')),
  matched_word text,
  message_text text,
  decision_source text NOT NULL DEFAULT 'hard_block' CHECK (decision_source IN ('hard_block', 'ai_verified')),
  ai_reason text,
  strike_number integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_moderation_logs_owner_created
  ON moderation_violation_logs (owner_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_moderation_logs_owner_chat_sender
  ON moderation_violation_logs (owner_id, channel, chat_id, sender_id);

-- Terapkan RLS Multi-Tenant Meseid
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'util_apply_tenant_defaults') THEN
    CALL util_apply_tenant_defaults('moderation_sender_strikes'::regclass);
    CALL util_apply_tenant_defaults('moderation_violation_logs'::regclass);
  END IF;
  IF EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'util_create_owner_policy') THEN
    CALL util_create_owner_policy('moderation_sender_strikes'::regclass);
    CALL util_create_owner_policy('moderation_violation_logs'::regclass);
  END IF;
END;
$$;

DROP POLICY IF EXISTS system_ctx_moderation_sender_strikes ON moderation_sender_strikes;
CREATE POLICY system_ctx_moderation_sender_strikes ON moderation_sender_strikes
  FOR ALL TO meseid_system_ctx
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS system_ctx_moderation_violation_logs ON moderation_violation_logs;
CREATE POLICY system_ctx_moderation_violation_logs ON moderation_violation_logs
  FOR ALL TO meseid_system_ctx
  USING (true)
  WITH CHECK (true);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE moderation_sender_strikes
  TO meseid_owner_ctx, meseid_system_ctx, meseid_app;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE moderation_violation_logs
  TO meseid_owner_ctx, meseid_system_ctx, meseid_app;
