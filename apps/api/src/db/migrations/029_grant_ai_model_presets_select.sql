-- Migration: 029_grant_ai_model_presets_select.sql
-- Description: Ensure runtime and context roles have SELECT permission on ai_model_presets on fresh databases.

GRANT SELECT ON ai_model_presets TO meseid_app, meseid_owner_ctx, meseid_admin_ctx, meseid_system_ctx;
