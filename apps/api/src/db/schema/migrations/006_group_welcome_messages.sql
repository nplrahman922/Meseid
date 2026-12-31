-- =============================================================================
-- migrations/006_group_welcome_messages.sql
-- Backward-compatible migration (Expand-and-Contract) for Group Welcome Messages
-- on WhatsApp & Telegram groups stored in channel_access_rules (RLS-protected).
-- =============================================================================

ALTER TABLE channel_access_rules
  ADD COLUMN IF NOT EXISTS welcome_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS welcome_template text,
  ADD COLUMN IF NOT EXISTS welcome_mention_member boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS welcome_delay_seconds integer NOT NULL DEFAULT 3,
  ADD COLUMN IF NOT EXISTS welcome_ai_enhance boolean NOT NULL DEFAULT false;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'chk_channel_access_welcome_delay'
  ) THEN
    ALTER TABLE channel_access_rules
      ADD CONSTRAINT chk_channel_access_welcome_delay
      CHECK (welcome_delay_seconds BETWEEN 0 AND 30);
  END IF;
END $$;

COMMENT ON COLUMN channel_access_rules.welcome_enabled IS
  'Aktifkan sapaan otomatis saat anggota baru masuk ke grup WhatsApp/Telegram (default nonaktif).';
COMMENT ON COLUMN channel_access_rules.welcome_template IS
  'Template sapaan kustom per grup. Mendukung variabel {mention}, {nama}, {grup}, {bisnis}, {jam_buka}.';
COMMENT ON COLUMN channel_access_rules.welcome_mention_member IS
  'Apakah bot otomatis me-mention anggota baru pada pesan sapaan grup.';
COMMENT ON COLUMN channel_access_rules.welcome_delay_seconds IS
  'Jeda natural (0-30 detik) sebelum bot mengirim pesan sapaan grup.';
COMMENT ON COLUMN channel_access_rules.welcome_ai_enhance IS
  'Khusus Paket Pro: izinkan AI memparafrase tipis template sapaan agar terasa lebih natural.';
