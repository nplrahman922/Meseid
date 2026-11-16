-- Migration: 037_customer_booking_settings.sql
-- Description: Tambah saklar ON/OFF dan konfigurasi notifikasi booking jadwal tamu pada tabel bot_configs.

ALTER TABLE bot_configs
  ADD COLUMN IF NOT EXISTS customer_booking_config jsonb NOT NULL
  DEFAULT '{"enabled":false,"notify_owner":true,"notify_channel":"auto","notify_customer_on_decision":true,"custom_recipient":null}'::jsonb;

-- Aktifkan otomatis untuk tenant yang sudah memiliki riwayat booking agar alur eksisting tetap berjalan.
UPDATE bot_configs bc
SET customer_booking_config = jsonb_set(bc.customer_booking_config, '{enabled}', 'true'::jsonb, true)
WHERE EXISTS (
  SELECT 1 FROM bookings b WHERE b.owner_id = bc.owner_id
);

COMMENT ON COLUMN bot_configs.customer_booking_config IS
  'Konfigurasi fitur booking jadwal pelanggan/tamu: enabled (saklar ON/OFF), notify_owner, notify_channel, notify_customer_on_decision, custom_recipient.';
