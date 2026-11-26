-- Migration 059: Infrastruktur Multi-Provider AI (ai_providers) & Ekstensi Multimodal/Runtime ai_model_presets
-- Keamanan: API key dienkripsi AES-256-GCM (bytea); role meseid_owner_ctx DITOLAK TOTAL membaca ai_providers.

CREATE TABLE IF NOT EXISTS ai_providers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_code text UNIQUE NOT NULL,
  display_name text NOT NULL,
  driver_type text NOT NULL CHECK (
    driver_type IN (
      'vercel_gateway',
      'openrouter',
      'huggingface_router',
      'gemini_openai',
      'groq',
      'qwen_dashscope',
      'openai_compatible'
    )
  ),
  base_url text NOT NULL,
  api_key_enc bytea,
  api_key_hint text,
  extra_headers jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  last_tested_at timestamptz,
  last_test_status text CHECK (last_test_status IS NULL OR last_test_status IN ('healthy', 'error')),
  last_test_latency_ms integer,
  last_test_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_providers_active ON ai_providers (is_active, driver_type);

ALTER TABLE ai_providers ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_providers FORCE ROW LEVEL SECURITY;

REVOKE ALL ON ai_providers FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON ai_providers TO meseid_admin_ctx, meseid_system_ctx;

DROP POLICY IF EXISTS admin_all_ai_providers ON ai_providers;
CREATE POLICY admin_all_ai_providers
  ON ai_providers
  FOR ALL
  TO meseid_admin_ctx
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS system_all_ai_providers ON ai_providers;
CREATE POLICY system_all_ai_providers
  ON ai_providers
  FOR ALL
  TO meseid_system_ctx
  USING (true)
  WITH CHECK (true);

-- Fungsi aman bagi meseid_owner_ctx untuk mengecek apakah provider preset aktif tanpa akses ke ai_providers
CREATE OR REPLACE FUNCTION fn_is_ai_provider_active(p_provider_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN p_provider_id IS NULL THEN true
    ELSE COALESCE((SELECT is_active FROM ai_providers WHERE id = p_provider_id), false)
  END;
$$;

REVOKE ALL ON FUNCTION fn_is_ai_provider_active(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION fn_is_ai_provider_active(uuid) TO meseid_owner_ctx, meseid_admin_ctx, meseid_system_ctx;

-- Fungsi aman Zero-Knowledge bagi Admin untuk menghitung berapa owner yang masih memakai preset tertentu (soft-guard hapus)
CREATE OR REPLACE FUNCTION fn_count_preset_usage(p_preset_code text, p_model_id text)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT count(*)::int
  FROM bot_configs
  WHERE selected_model_id IN (p_preset_code, p_model_id)
     OR assistant_model_id IN (p_preset_code, p_model_id)
     OR admin_model_id IN (p_preset_code, p_model_id);
$$;

REVOKE ALL ON FUNCTION fn_count_preset_usage(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION fn_count_preset_usage(text, text) TO meseid_admin_ctx, meseid_system_ctx;

-- Perluas ai_model_presets secara backward-compatible (semua 7 preset lama tetap provider_id = NULL -> default Vercel .env)
ALTER TABLE ai_model_presets
  ADD COLUMN IF NOT EXISTS provider_id uuid REFERENCES ai_providers(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS max_input_tokens integer NOT NULL DEFAULT 16000 CHECK (max_input_tokens >= 512 AND max_input_tokens <= 2000000),
  ADD COLUMN IF NOT EXISTS timeout_ms integer NOT NULL DEFAULT 60000 CHECK (timeout_ms >= 5000 AND timeout_ms <= 120000),
  ADD COLUMN IF NOT EXISTS allowed_personas text NOT NULL DEFAULT 'both' CHECK (allowed_personas IN ('both', 'assistant', 'admin'));

REVOKE INSERT, UPDATE, DELETE ON ai_model_presets FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON ai_model_presets TO meseid_admin_ctx, meseid_system_ctx;
GRANT SELECT ON ai_model_presets TO meseid_owner_ctx;
