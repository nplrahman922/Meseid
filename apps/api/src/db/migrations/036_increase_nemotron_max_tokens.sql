-- Migration: 036_increase_nemotron_max_tokens.sql
-- Keterangan: Menaikkan batas max_tokens preset Nemotron 3.5 Free (nvidia/nemotron-3.5-lightning-free) menjadi 64000.

UPDATE ai_model_presets
SET max_tokens = 64000,
    updated_at = now()
WHERE preset_code = 'nemotron-free'
   OR model_id = 'nvidia/nemotron-3.5-lightning-free';
