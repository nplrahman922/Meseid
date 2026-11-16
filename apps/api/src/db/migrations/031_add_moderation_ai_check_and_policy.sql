-- Migration: 031_add_moderation_ai_check_and_policy.sql
-- Keterangan: Menambahkan dukungan verifikasi kontekstual AI untuk kata bermakna ganda
--             serta kebijakan moderasi grup per tenant pada bot_configs.

ALTER TABLE moderation_lexicons
  ADD COLUMN IF NOT EXISTS requires_ai_check boolean NOT NULL DEFAULT false;

-- Tandai kata-kata bermakna ganda/homonim yang sering muncul di obrolan normal agar diverifikasi AI terlebih dahulu
UPDATE moderation_lexicons
SET requires_ai_check = true,
    updated_at = now()
WHERE term IN ('anjing', 'babi', 'asu', 'tai', 'sesat', 'kafir');

-- Dukungan mode moderasi grup & instruksi khusus per pemilik bisnis
ALTER TABLE bot_configs
  ADD COLUMN IF NOT EXISTS group_moderation_mode text NOT NULL DEFAULT 'smart_ai'
    CHECK (group_moderation_mode IN ('smart_ai', 'strict')),
  ADD COLUMN IF NOT EXISTS group_moderation_instructions text;
