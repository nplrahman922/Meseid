-- Migration 056: Aktifkan kapabilitas Live Web Search (vercel:perplexity_search) untuk preset Qwen 3.8 Omni Flash
-- Sudah diverifikasi kompatibel dengan Vercel AI Gateway server-tool grounding.

UPDATE ai_model_presets
SET supports_web_search = true,
    extra_params = jsonb_set(COALESCE(extra_params, '{}'::jsonb), '{search_grounding}', 'true'::jsonb, true),
    updated_at = now()
WHERE preset_code = 'qwen-38-omni' OR model_id = 'alibaba/qwen3.8-omni-flash';
