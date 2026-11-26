-- Migration 057: Grant SELECT kolom biaya & billing metadata pada token_usage_logs untuk meseid_admin_ctx
-- Tetap mematuhi batas zero-knowledge (tidak ada isi pesan/prompt).

GRANT SELECT (provider_cost_usd, billed_cost_usd, billing_mode, is_guardrail)
  ON token_usage_logs TO meseid_admin_ctx;
