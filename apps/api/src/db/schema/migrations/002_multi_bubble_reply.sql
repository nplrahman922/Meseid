-- =============================================================================
-- migrations/002_multi_bubble_reply.sql
-- Idempotent incremental migration for Multi-Bubble Natural Reply (Admin Toko)
-- and Per-Entry Knowledge Base Separate Bubble setting.
-- =============================================================================

ALTER TABLE bot_configs
  ADD COLUMN IF NOT EXISTS multi_bubble_reply_enabled boolean NOT NULL DEFAULT true;

COMMENT ON COLUMN bot_configs.multi_bubble_reply_enabled IS
  'Saklar ON/OFF balasan multi-bubble natural (1-3 pesan berurutan) untuk Admin Toko di chat pribadi.';

ALTER TABLE knowledge_base
  ADD COLUMN IF NOT EXISTS send_as_separate_bubble boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN knowledge_base.send_as_separate_bubble IS
  'Jika true, AI diarahkan mengirim isi entri KB ini (mis. formulir/template copy-paste) sebagai bubble pesan tersendiri saat mode multi-bubble aktif.';
