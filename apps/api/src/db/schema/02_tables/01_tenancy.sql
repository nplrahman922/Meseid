-- =============================================================================
-- 02_tables/01_tenancy.sql
-- Identity, multi-tenant owner profiles, channel/Google connections, bot
-- configuration, and knowledge base tables.
-- =============================================================================

-- 1. Users
CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  google_sub text NOT NULL UNIQUE,
  email citext NOT NULL UNIQUE,
  role text NOT NULL CHECK (role IN ('owner', 'admin')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'deleted')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Owners (Business Tenants)
CREATE TABLE IF NOT EXISTS owners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  business_name text NOT NULL,
  business_type text NOT NULL CHECK (business_type IN ('kuliner', 'toko', 'jasa', 'lainnya')),
  timezone text NOT NULL DEFAULT 'Asia/Jakarta',
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  suspended_reason text,
  phone text,
  custom_business_type text,
  business_description text,
  onboarding_completed boolean NOT NULL DEFAULT false,
  onboarding_offer_pending boolean NOT NULL DEFAULT false,
  owner_name text,
  business_address text,
  city text,
  npwp text,
  taxpayer_type text NOT NULL DEFAULT 'umkm_pp55_final',
  fiscal_year_start_month integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_owners_taxpayer_type
    CHECK (taxpayer_type IN ('umkm_pp55_final', 'orang_pribadi_norma', 'badan_pembukuan_umum')),
  CONSTRAINT chk_owners_fiscal_year_start_month
    CHECK (fiscal_year_start_month BETWEEN 1 AND 12)
);

-- 3. Google Connections
CREATE TABLE IF NOT EXISTS google_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL UNIQUE REFERENCES owners(id) ON DELETE CASCADE,
  scopes text[] NOT NULL DEFAULT '{}',
  refresh_token_enc bytea,
  access_token_enc bytea,
  token_expires_at timestamptz,
  calendar_id text,
  drive_root_folder_id text,
  status text NOT NULL DEFAULT 'connected' CHECK (status IN ('connected', 'revoked', 'error')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 4. Channel Connections (WhatsApp / Telegram)
CREATE TABLE IF NOT EXISTS channel_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  channel text NOT NULL CHECK (channel IN ('whatsapp', 'telegram')),
  external_account_id text NOT NULL,
  status text NOT NULL DEFAULT 'connected' CHECK (status IN ('connected', 'disconnected', 'error')),
  session_ref text,
  credentials_enc bytea,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_channel_account UNIQUE (channel, external_account_id)
);

-- 5. Bot Configs (Dual-Persona, Model Selection, Moderation, Schedule & Booking)
CREATE TABLE IF NOT EXISTS bot_configs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL UNIQUE REFERENCES owners(id) ON DELETE CASCADE,
  assistant_bot_name text NOT NULL DEFAULT 'Asisten Bisnis',
  assistant_persona_prompt text,
  admin_bot_name text NOT NULL DEFAULT 'Admin Toko',
  admin_persona_prompt text,
  persona_prompt text,
  selected_model_id text DEFAULT 'nvidia/nemotron-3.5-lightning-free',
  assistant_model_id text,
  admin_model_id text,
  admin_language text NOT NULL DEFAULT 'auto',
  assistant_language text NOT NULL DEFAULT 'auto',
  customer_access_mode text NOT NULL DEFAULT 'open' CHECK (customer_access_mode IN ('open', 'whitelist')),
  allowed_contacts jsonb NOT NULL DEFAULT '[]'::jsonb,
  allowed_groups jsonb NOT NULL DEFAULT '[]'::jsonb,
  auto_reply_enabled boolean NOT NULL DEFAULT true,
  multi_bubble_reply_enabled boolean NOT NULL DEFAULT true,
  business_hours jsonb NOT NULL DEFAULT '{}'::jsonb,
  banned_words jsonb NOT NULL DEFAULT '[]'::jsonb,
  group_moderation_enabled boolean NOT NULL DEFAULT true,
  group_moderation_mode text NOT NULL DEFAULT 'smart_ai'
    CHECK (group_moderation_mode IN ('smart_ai', 'strict')),
  group_moderation_instructions text,
  schedule_reminder_config jsonb NOT NULL
    DEFAULT '{"enabled":true,"lead_minutes":[10],"notify_on_start":true,"preferred_channel":"auto","custom_recipient":null}'::jsonb,
  customer_booking_config jsonb NOT NULL
    DEFAULT '{"enabled":false,"notify_owner":true,"notify_channel":"auto","notify_customer_on_decision":true,"custom_recipient":null}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON COLUMN bot_configs.admin_language IS
  'Preferensi bahasa balasan admin toko yang bebas didefinisikan owner (default: auto)';
COMMENT ON COLUMN bot_configs.assistant_language IS
  'Preferensi bahasa balasan asisten pemilik yang bebas didefinisikan owner (default: auto)';
COMMENT ON COLUMN bot_configs.customer_booking_config IS
  'Konfigurasi fitur booking jadwal pelanggan/tamu: enabled (saklar ON/OFF), notify_owner, notify_channel, notify_customer_on_decision, custom_recipient.';

-- 6. Knowledge Base (Dynamic category without rigid check constraint)
CREATE TABLE IF NOT EXISTS knowledge_base (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  category text NOT NULL DEFAULT 'faq',
  title text NOT NULL,
  content text NOT NULL,
  is_internal boolean NOT NULL DEFAULT false,
  send_as_separate_bubble boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 7. Knowledge Base Media Attachments (Max 5 MB)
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

-- 8. Live Spreadsheet Knowledge Base Sources (Google Sheets -> KB)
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
