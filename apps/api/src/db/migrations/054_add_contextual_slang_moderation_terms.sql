-- Migration: 054_add_contextual_slang_moderation_terms.sql
-- Keterangan: Menambahkan slang ambigu ('biji') ke kamus moderasi dengan verifikasi kontekstual Smart AI.

INSERT INTO moderation_lexicons (term, category, is_active, source, requires_ai_check, notes)
VALUES (
  'biji',
  'profanity',
  true,
  'seed',
  true,
  'Slang umpatan kontekstual; diizinkan dalam konteks produk normal (mis. 2 biji) namun ditahan bila sebagai umpatan berdiri sendiri.'
)
ON CONFLICT (term) DO UPDATE
SET requires_ai_check = true,
    is_active = true,
    updated_at = now();
