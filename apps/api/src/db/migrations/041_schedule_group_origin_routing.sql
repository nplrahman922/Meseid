-- Migration: 041_schedule_group_origin_routing.sql
-- Description: Simpan metadata ruang asal (DM vs Grup & pembuat jadwal) untuk routing pengingat jadwal yang tepat sasaran.

ALTER TABLE schedules
  ADD COLUMN IF NOT EXISTS origin_channel text NULL,
  ADD COLUMN IF NOT EXISTS origin_chat_id text NULL,
  ADD COLUMN IF NOT EXISTS origin_chat_type text NULL,
  ADD COLUMN IF NOT EXISTS created_by_sender_id text NULL,
  ADD COLUMN IF NOT EXISTS created_by_name text NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_schedules_origin_channel'
  ) THEN
    ALTER TABLE schedules
      ADD CONSTRAINT chk_schedules_origin_channel
      CHECK (origin_channel IS NULL OR origin_channel IN ('whatsapp', 'telegram', 'web'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_schedules_origin_chat_type'
  ) THEN
    ALTER TABLE schedules
      ADD CONSTRAINT chk_schedules_origin_chat_type
      CHECK (origin_chat_type IS NULL OR origin_chat_type IN ('group', 'private'));
  END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_schedules_owner_origin_chat
  ON schedules (owner_id, origin_chat_id)
  WHERE origin_chat_id IS NOT NULL;
