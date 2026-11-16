-- Migration: 034_schedule_reminder_settings.sql
-- Description: Tambah konfigurasi hybrid pengingat jadwal (global owner + override per-meet) & perluas tabel reminders.

-- 1. Default global pengingat jadwal per owner di bot_configs
ALTER TABLE bot_configs
  ADD COLUMN IF NOT EXISTS schedule_reminder_config jsonb NOT NULL
  DEFAULT '{"enabled":true,"lead_minutes":[10],"notify_on_start":true,"preferred_channel":"auto","custom_recipient":null}'::jsonb;

-- 2. Custom override pengingat per jadwal (NULL = ikuti default global owner)
ALTER TABLE schedules
  ADD COLUMN IF NOT EXISTS reminder_minutes_override integer[] NULL,
  ADD COLUMN IF NOT EXISTS notify_on_start_override boolean NULL;

-- 3. Perluas tabel reminders untuk membedakan pra-acara (lead_minutes > 0) & tepat jam mulai (lead_minutes = 0)
ALTER TABLE reminders
  ADD COLUMN IF NOT EXISTS lead_minutes integer NOT NULL DEFAULT 10,
  ADD COLUMN IF NOT EXISTS sent_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS error_message text NULL;

DO $$
DECLARE
  c_name text;
BEGIN
  SELECT con.conname INTO c_name
  FROM pg_constraint con
  JOIN pg_class rel ON rel.oid = con.conrelid
  WHERE rel.relname = 'reminders'
    AND con.contype = 'c'
    AND pg_get_constraintdef(con.oid) ILIKE '%status%'
  LIMIT 1;

  IF c_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE reminders DROP CONSTRAINT %I', c_name);
  END IF;
END;
$$;

ALTER TABLE reminders
  ADD CONSTRAINT reminders_status_check
  CHECK (status IN ('pending', 'sending', 'sent', 'failed', 'cancelled'));

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'uq_reminders_schedule_channel_recipient_lead'
  ) THEN
    ALTER TABLE reminders
      ADD CONSTRAINT uq_reminders_schedule_channel_recipient_lead
      UNIQUE (schedule_id, channel, recipient, lead_minutes);
  END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_reminders_pending_due
  ON reminders (remind_at)
  WHERE status = 'pending';
