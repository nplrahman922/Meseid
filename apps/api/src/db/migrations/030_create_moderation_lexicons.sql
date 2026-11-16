-- Migration: 030_create_moderation_lexicons.sql
-- Keterangan: Tabel kamus moderasi global dinamis (SARA, Profanity, Spam) beserta data seed awal.
-- Memungkinkan Admin menambah kata baru atau menonaktifkan kata yang sudah tidak relevan tanpa redeploy.

CREATE TABLE IF NOT EXISTS moderation_lexicons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  term text NOT NULL UNIQUE,
  category text NOT NULL CHECK (category IN ('sara', 'profanity', 'spam')),
  is_active boolean NOT NULL DEFAULT true,
  source text NOT NULL DEFAULT 'seed' CHECK (source IN ('seed', 'admin')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_moderation_lexicons_active_category
  ON moderation_lexicons (is_active, category);

-- Hak akses sesuai pola role PostgreSQL Meseid
GRANT SELECT ON TABLE moderation_lexicons
  TO meseid_app, meseid_system_ctx, meseid_owner_ctx;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE moderation_lexicons
  TO meseid_admin_ctx;

-- Seed awal kamus SARA
INSERT INTO moderation_lexicons (term, category, is_active, source) VALUES
  ('kafir', 'sara', true, 'seed'),
  ('penista agama', 'sara', true, 'seed'),
  ('sesat', 'sara', true, 'seed'),
  ('pribumi kafir', 'sara', true, 'seed'),
  ('antek aseng', 'sara', true, 'seed'),
  ('antek yahudi', 'sara', true, 'seed'),
  ('cina bangsat', 'sara', true, 'seed'),
  ('jawa kuli', 'sara', true, 'seed'),
  ('batak kasar', 'sara', true, 'seed'),
  ('papua monyet', 'sara', true, 'seed'),
  ('teroris agama', 'sara', true, 'seed'),
  ('syiah sesat', 'sara', true, 'seed'),
  ('wahabi sesat', 'sara', true, 'seed'),
  ('babi kristen', 'sara', true, 'seed'),
  ('onta islam', 'sara', true, 'seed')
ON CONFLICT (term) DO NOTHING;

-- Seed awal kamus kata kasar & slang Indonesia
INSERT INTO moderation_lexicons (term, category, is_active, source) VALUES
  ('anjing', 'profanity', true, 'seed'),
  ('anjir', 'profanity', true, 'seed'),
  ('anjrit', 'profanity', true, 'seed'),
  ('babi', 'profanity', true, 'seed'),
  ('bangsat', 'profanity', true, 'seed'),
  ('bajingan', 'profanity', true, 'seed'),
  ('kontol', 'profanity', true, 'seed'),
  ('memek', 'profanity', true, 'seed'),
  ('pantek', 'profanity', true, 'seed'),
  ('perek', 'profanity', true, 'seed'),
  ('jembut', 'profanity', true, 'seed'),
  ('itil', 'profanity', true, 'seed'),
  ('ngentot', 'profanity', true, 'seed'),
  ('pepek', 'profanity', true, 'seed'),
  ('tai', 'profanity', true, 'seed'),
  ('kampret', 'profanity', true, 'seed'),
  ('bego', 'profanity', true, 'seed'),
  ('goblok', 'profanity', true, 'seed'),
  ('tolol', 'profanity', true, 'seed'),
  ('idiot', 'profanity', true, 'seed'),
  ('cacat mental', 'profanity', true, 'seed'),
  ('pukimak', 'profanity', true, 'seed'),
  ('lonte', 'profanity', true, 'seed'),
  ('pelacur', 'profanity', true, 'seed'),
  ('sundal', 'profanity', true, 'seed'),
  ('cukimai', 'profanity', true, 'seed'),
  ('asu', 'profanity', true, 'seed'),
  ('matamu', 'profanity', true, 'seed'),
  ('jancok', 'profanity', true, 'seed'),
  ('jancuk', 'profanity', true, 'seed'),
  ('dancok', 'profanity', true, 'seed'),
  ('tempik', 'profanity', true, 'seed'),
  ('ajg', 'profanity', true, 'seed'),
  ('anj', 'profanity', true, 'seed'),
  ('bgst', 'profanity', true, 'seed'),
  ('bgsd', 'profanity', true, 'seed'),
  ('kntl', 'profanity', true, 'seed'),
  ('mmk', 'profanity', true, 'seed'),
  ('ngtd', 'profanity', true, 'seed'),
  ('peler', 'profanity', true, 'seed'),
  ('cok', 'profanity', true, 'seed'),
  ('cuk', 'profanity', true, 'seed'),
  ('coeg', 'profanity', true, 'seed'),
  ('brengsek', 'profanity', true, 'seed'),
  ('keparat', 'profanity', true, 'seed'),
  ('sialan', 'profanity', true, 'seed'),
  ('pecun', 'profanity', true, 'seed'),
  ('jablay', 'profanity', true, 'seed'),
  ('taik', 'profanity', true, 'seed'),
  ('goblog', 'profanity', true, 'seed')
ON CONFLICT (term) DO NOTHING;

-- Seed awal kamus spam, judi online, pinjol & pornografi
INSERT INTO moderation_lexicons (term, category, is_active, source) VALUES
  ('slot gacor', 'spam', true, 'seed'),
  ('slot online', 'spam', true, 'seed'),
  ('judol', 'spam', true, 'seed'),
  ('judi online', 'spam', true, 'seed'),
  ('maxwin', 'spam', true, 'seed'),
  ('pragmatic play', 'spam', true, 'seed'),
  ('situs gacor', 'spam', true, 'seed'),
  ('daftar slot', 'spam', true, 'seed'),
  ('link slot', 'spam', true, 'seed'),
  ('scatter hitam', 'spam', true, 'seed'),
  ('zeus gacor', 'spam', true, 'seed'),
  ('olympus gacor', 'spam', true, 'seed'),
  ('depo pulsa', 'spam', true, 'seed'),
  ('depo 10k', 'spam', true, 'seed'),
  ('depo 25k', 'spam', true, 'seed'),
  ('wd kilat', 'spam', true, 'seed'),
  ('pinjol tanpa ktp', 'spam', true, 'seed'),
  ('pinjol cair', 'spam', true, 'seed'),
  ('dana kaget tipu', 'spam', true, 'seed'),
  ('bokep', 'spam', true, 'seed'),
  ('open bo', 'spam', true, 'seed'),
  ('vcs barbar', 'spam', true, 'seed'),
  ('link bokep', 'spam', true, 'seed'),
  ('video porno', 'spam', true, 'seed')
ON CONFLICT (term) DO NOTHING;
