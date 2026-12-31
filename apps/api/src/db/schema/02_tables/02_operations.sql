-- =============================================================================
-- 02_tables/02_operations.sql
-- Documents, scheduling, bookings, reminders, chat ingestion, moderation,
-- and operational admin tables.
-- =============================================================================

-- 1. Documents & Versions
CREATE TABLE IF NOT EXISTS documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('laporan', 'struk', 'lainnya', 'invoice', 'quotation', 'receipt', 'inbound')),
  title text NOT NULL,
  drive_file_id text NOT NULL,
  mime text NOT NULL DEFAULT 'application/pdf',
  period_start date,
  period_end date,
  sync_status text NOT NULL DEFAULT 'current',
  period_granularity text,
  report_scope text,
  template_key text,
  snapshot_json jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_documents_period_range
    CHECK (period_start IS NULL OR period_end IS NULL OR period_end >= period_start),
  CONSTRAINT chk_documents_sync_status
    CHECK (sync_status IN ('current', 'outdated')),
  CONSTRAINT chk_documents_period_granularity
    CHECK (period_granularity IS NULL OR period_granularity IN ('daily', 'weekly', 'monthly', 'annual'))
);

CREATE INDEX IF NOT EXISTS idx_documents_owner_kind_updated
  ON documents (owner_id, kind, updated_at DESC);

CREATE TABLE IF NOT EXISTS document_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  version_no integer NOT NULL,
  drive_revision_id text,
  checksum text,
  local_storage_key text,
  mime text,
  file_name text,
  byte_size integer,
  snapshot_json jsonb,
  diff_summary jsonb,
  change_note text,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_doc_version UNIQUE (document_id, version_no)
);

-- 2. Schedules, Bookings & Reminders
CREATE TABLE IF NOT EXISTS schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  google_event_id text,
  title text NOT NULL,
  start_at timestamptz NOT NULL,
  end_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled', 'tentative')),
  source text NOT NULL CHECK (source IN ('chat', 'booking', 'dashboard')),
  reminder_minutes_override integer[],
  notify_on_start_override boolean,
  origin_channel text,
  origin_chat_id text,
  origin_chat_type text,
  created_by_sender_id text,
  created_by_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_schedule_dates CHECK (end_at > start_at),
  CONSTRAINT uq_schedules_owner_google_event UNIQUE (owner_id, google_event_id),
  CONSTRAINT exclude_overlapping_confirmed_schedules EXCLUDE USING gist (
    owner_id WITH =,
    tstzrange(start_at, end_at, '[)') WITH &&
  ) WHERE (status = 'confirmed'),
  CONSTRAINT chk_schedules_origin_channel
    CHECK (origin_channel IS NULL OR origin_channel IN ('whatsapp', 'telegram', 'web')),
  CONSTRAINT chk_schedules_origin_chat_type
    CHECK (origin_chat_type IS NULL OR origin_chat_type IN ('group', 'private'))
);

CREATE INDEX IF NOT EXISTS idx_schedules_owner_origin_chat
  ON schedules (owner_id, origin_chat_id)
  WHERE origin_chat_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  customer_name text NOT NULL,
  customer_phone text NOT NULL,
  service_name text NOT NULL,
  requested_start_at timestamptz NOT NULL,
  requested_end_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled', 'negotiating')),
  schedule_id uuid REFERENCES schedules(id) ON DELETE SET NULL,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS reminders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  schedule_id uuid NOT NULL REFERENCES schedules(id) ON DELETE CASCADE,
  channel text NOT NULL CHECK (channel IN ('whatsapp', 'telegram')),
  recipient text NOT NULL,
  remind_at timestamptz NOT NULL,
  lead_minutes integer NOT NULL DEFAULT 10,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'sending', 'sent', 'failed', 'cancelled')),
  sent_at timestamptz,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_reminders_schedule_channel_recipient_lead
    UNIQUE (schedule_id, channel, recipient, lead_minutes)
);

CREATE INDEX IF NOT EXISTS idx_reminders_pending_due
  ON reminders (remind_at)
  WHERE status = 'pending';

-- 3. Ingestion, Chat History & Channel Access Control
CREATE TABLE IF NOT EXISTS inbound_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel text NOT NULL CHECK (channel IN ('whatsapp', 'telegram')),
  external_message_id text NOT NULL,
  owner_id uuid REFERENCES owners(id) ON DELETE CASCADE,
  sender_id text NOT NULL,
  payload_hash text,
  status text NOT NULL DEFAULT 'processing'
    CHECK (status IN ('received', 'processing', 'processed', 'done', 'failed', 'duplicate')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_inbound_channel_msg UNIQUE (channel, external_message_id)
);

CREATE TABLE IF NOT EXISTS chat_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  channel text NOT NULL CHECK (channel IN ('whatsapp', 'telegram')),
  external_sender_id text NOT NULL,
  summary text NOT NULL,
  intent text,
  sentiment text CHECK (sentiment IN ('positive', 'neutral', 'negative')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS conversation_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seq bigserial UNIQUE,
  owner_id uuid NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  channel text NOT NULL CHECK (channel IN ('whatsapp', 'telegram')),
  sender_id text NOT NULL,
  is_owner boolean NOT NULL DEFAULT false,
  persona text NOT NULL CHECK (persona IN ('admin', 'assistant')),
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_conv_messages_lookup
  ON conversation_messages (owner_id, channel, sender_id, is_owner, seq DESC);

CREATE TABLE IF NOT EXISTS unanswered_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  question_text text NOT NULL,
  times_asked integer NOT NULL DEFAULT 1,
  resolved boolean NOT NULL DEFAULT false,
  resolved_by_kb_id uuid REFERENCES knowledge_base(id) ON DELETE SET NULL,
  channel text NOT NULL DEFAULT 'whatsapp' CHECK (channel IN ('whatsapp', 'telegram')),
  rejection_reason text NOT NULL DEFAULT 'missing_kb'
    CHECK (rejection_reason IN (
      'missing_kb', 'jailbreak', 'leakage', 'out_of_scope',
      'fallback', 'ambiguous', 'moderation_violation'
    )),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_unanswered_questions_owner_resolved
  ON unanswered_questions (owner_id, resolved);

CREATE TABLE IF NOT EXISTS channel_link_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  channel text NOT NULL CHECK (channel IN ('whatsapp', 'telegram')),
  target_external_id text NOT NULL,
  code_hash text NOT NULL,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '10 minutes'),
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS channel_access_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  channel text NOT NULL CHECK (channel IN ('whatsapp', 'telegram')),
  target_type text NOT NULL CHECK (target_type IN ('number', 'group')),
  target_id text NOT NULL,
  target_name text NOT NULL,
  custom_label text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled', 'blocked')),
  persona_mode text NOT NULL DEFAULT 'admin' CHECK (persona_mode IN ('assistant', 'admin')),
  trigger_mode text NOT NULL DEFAULT 'mention_or_reply' CHECK (trigger_mode IN ('mention_or_reply', 'always')),
  welcome_enabled boolean NOT NULL DEFAULT false,
  welcome_template text,
  welcome_mention_member boolean NOT NULL DEFAULT true,
  welcome_delay_seconds integer NOT NULL DEFAULT 3 CHECK (welcome_delay_seconds BETWEEN 0 AND 30),
  welcome_ai_enhance boolean NOT NULL DEFAULT false,
  behavior_summary text,
  behavior_analyzed_at timestamptz,
  last_interaction_at timestamptz DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_owner_channel_target UNIQUE (owner_id, channel, target_id)
);

CREATE INDEX IF NOT EXISTS idx_channel_access_lookup ON channel_access_rules (owner_id, channel, target_id);
CREATE INDEX IF NOT EXISTS idx_channel_access_status ON channel_access_rules (owner_id, status);
CREATE INDEX IF NOT EXISTS idx_channel_access_type ON channel_access_rules (owner_id, target_type);

-- 4. Moderation Lexicons & Violation Tracking
CREATE TABLE IF NOT EXISTS moderation_lexicons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  term text NOT NULL UNIQUE,
  category text NOT NULL CHECK (category IN ('sara', 'profanity', 'spam')),
  is_active boolean NOT NULL DEFAULT true,
  source text NOT NULL DEFAULT 'seed' CHECK (source IN ('seed', 'admin')),
  requires_ai_check boolean NOT NULL DEFAULT false,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_moderation_lexicons_active_category
  ON moderation_lexicons (is_active, category);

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

-- 5. Operations & Admin Telemetry
CREATE TABLE IF NOT EXISTS system_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  level text NOT NULL CHECK (level IN ('debug', 'info', 'warn', 'error', 'fatal')),
  component text NOT NULL,
  code text NOT NULL,
  message text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  severity text NOT NULL CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  title text NOT NULL,
  description text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'acknowledged', 'resolved')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS admin_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid REFERENCES users(id) ON DELETE SET NULL,
  target_owner_id uuid,
  action text NOT NULL,
  reason text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
