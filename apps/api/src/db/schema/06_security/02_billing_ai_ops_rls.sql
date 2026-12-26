-- =============================================================================
-- 06_security/02_billing_ai_ops_rls.sql
-- RLS policies, REVOKEs, and least-privilege grants for Billing, AI Platform,
-- Documents & Scheduling, Chat/Moderation, and Operations/Admin.
-- =============================================================================

-- 1. Billing & USD Credit RLS Policies
DROP POLICY IF EXISTS plans_select_public ON plans;
CREATE POLICY plans_select_public ON plans FOR SELECT TO PUBLIC USING (true);
DROP POLICY IF EXISTS admin_update_plans ON plans;
CREATE POLICY admin_update_plans ON plans FOR UPDATE TO meseid_admin_ctx USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS owner_ctx_subscriptions ON subscriptions;
CREATE POLICY owner_ctx_subscriptions ON subscriptions FOR SELECT TO meseid_owner_ctx USING (owner_id = (SELECT app_owner_id()));
DROP POLICY IF EXISTS admin_ctx_subscriptions ON subscriptions;
CREATE POLICY admin_ctx_subscriptions ON subscriptions FOR SELECT TO meseid_admin_ctx USING (true);
DROP POLICY IF EXISTS system_ctx_subscriptions ON subscriptions;
CREATE POLICY system_ctx_subscriptions ON subscriptions FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS owner_ctx_payment_history ON payment_history;
CREATE POLICY owner_ctx_payment_history ON payment_history FOR SELECT TO meseid_owner_ctx USING (owner_id = (SELECT app_owner_id()));
DROP POLICY IF EXISTS admin_ctx_payment_history ON payment_history;
CREATE POLICY admin_ctx_payment_history ON payment_history FOR SELECT TO meseid_admin_ctx USING (true);
DROP POLICY IF EXISTS system_ctx_payment_history ON payment_history;
CREATE POLICY system_ctx_payment_history ON payment_history FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS public_select_free_quota_policies ON free_quota_policies;
CREATE POLICY public_select_free_quota_policies ON free_quota_policies
  FOR SELECT TO meseid_owner_ctx, meseid_system_ctx
  USING (owner_id IS NULL OR owner_id = (SELECT app_owner_id()));
DROP POLICY IF EXISTS admin_all_free_quota_policies ON free_quota_policies;
CREATE POLICY admin_all_free_quota_policies ON free_quota_policies FOR ALL TO meseid_admin_ctx USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS system_all_free_quota_policies ON free_quota_policies;
CREATE POLICY system_all_free_quota_policies ON free_quota_policies FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS owner_select_credit_wallets ON credit_wallets;
CREATE POLICY owner_select_credit_wallets ON credit_wallets FOR SELECT TO meseid_owner_ctx USING (owner_id = (SELECT app_owner_id()));
DROP POLICY IF EXISTS admin_select_credit_wallets ON credit_wallets;
CREATE POLICY admin_select_credit_wallets ON credit_wallets FOR SELECT TO meseid_admin_ctx USING (true);
DROP POLICY IF EXISTS system_all_credit_wallets ON credit_wallets;
CREATE POLICY system_all_credit_wallets ON credit_wallets FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS owner_select_credit_topup_lots ON credit_topup_lots;
CREATE POLICY owner_select_credit_topup_lots ON credit_topup_lots FOR SELECT TO meseid_owner_ctx USING (owner_id = (SELECT app_owner_id()));
DROP POLICY IF EXISTS admin_select_credit_topup_lots ON credit_topup_lots;
CREATE POLICY admin_select_credit_topup_lots ON credit_topup_lots FOR SELECT TO meseid_admin_ctx USING (true);
DROP POLICY IF EXISTS system_all_credit_topup_lots ON credit_topup_lots;
CREATE POLICY system_all_credit_topup_lots ON credit_topup_lots FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS owner_select_credit_ledger ON credit_ledger;
CREATE POLICY owner_select_credit_ledger ON credit_ledger FOR SELECT TO meseid_owner_ctx USING (owner_id = (SELECT app_owner_id()));
DROP POLICY IF EXISTS admin_select_credit_ledger ON credit_ledger;
CREATE POLICY admin_select_credit_ledger ON credit_ledger FOR SELECT TO meseid_admin_ctx USING (true);
DROP POLICY IF EXISTS system_all_credit_ledger ON credit_ledger;
CREATE POLICY system_all_credit_ledger ON credit_ledger FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS all_select_fx_rates ON fx_rates;
CREATE POLICY all_select_fx_rates ON fx_rates FOR SELECT TO meseid_owner_ctx, meseid_admin_ctx, meseid_system_ctx USING (true);
DROP POLICY IF EXISTS system_all_fx_rates ON fx_rates;
CREATE POLICY system_all_fx_rates ON fx_rates FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true);

-- Billing Grants & Function Permissions
GRANT SELECT ON plans TO PUBLIC;
GRANT SELECT ON plans, plan_prices, topup_packages, subscriptions, payment_history,
  free_quota_policies, credit_wallets, credit_topup_lots, credit_ledger, fx_rates
TO meseid_owner_ctx;

GRANT SELECT, UPDATE ON plans, plan_prices, topup_packages TO meseid_admin_ctx;
GRANT SELECT, INSERT, UPDATE, DELETE ON free_quota_policies TO meseid_admin_ctx;
GRANT SELECT ON subscriptions, payment_history, credit_wallets, credit_topup_lots, credit_ledger, fx_rates TO meseid_admin_ctx;

GRANT SELECT, INSERT, UPDATE, DELETE ON
  plans, plan_prices, topup_packages, subscriptions,
  free_quota_policies, credit_wallets, credit_topup_lots, credit_ledger, fx_rates
TO meseid_system_ctx;
GRANT SELECT, INSERT, UPDATE ON payment_history TO meseid_system_ctx;

REVOKE ALL ON FUNCTION fn_next_monday_midnight(timestamptz, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION fn_next_monday_midnight(timestamptz, text) TO meseid_owner_ctx, meseid_system_ctx, meseid_admin_ctx;
REVOKE ALL ON FUNCTION fn_next_day_midnight(timestamptz, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION fn_next_day_midnight(timestamptz, text) TO meseid_owner_ctx, meseid_system_ctx, meseid_admin_ctx;
REVOKE ALL ON FUNCTION fn_resolve_active_free_policy(uuid) FROM PUBLIC, meseid_app;
GRANT EXECUTE ON FUNCTION fn_resolve_active_free_policy(uuid) TO meseid_owner_ctx, meseid_system_ctx, meseid_admin_ctx;
REVOKE ALL ON FUNCTION fn_sync_wallet_lazy_rollover(uuid) FROM PUBLIC, meseid_app;
GRANT EXECUTE ON FUNCTION fn_sync_wallet_lazy_rollover(uuid) TO meseid_owner_ctx, meseid_system_ctx, meseid_admin_ctx;
REVOKE ALL ON FUNCTION fn_consume_credit_usd(uuid, text, text, text, numeric, boolean, integer, integer, integer) FROM PUBLIC, meseid_app;
GRANT EXECUTE ON FUNCTION fn_consume_credit_usd(uuid, text, text, text, numeric, boolean, integer, integer, integer) TO meseid_owner_ctx, meseid_system_ctx;
REVOKE ALL ON FUNCTION fn_activate_subscription(text) FROM PUBLIC, meseid_app;
GRANT EXECUTE ON FUNCTION fn_activate_subscription(text) TO meseid_system_ctx, meseid_admin_ctx;
REVOKE ALL ON FUNCTION fn_admin_adjust_credit_usd(uuid, numeric, integer, text, text) FROM PUBLIC, meseid_app;
GRANT EXECUTE ON FUNCTION fn_admin_adjust_credit_usd(uuid, numeric, integer, text, text) TO meseid_system_ctx, meseid_admin_ctx;
REVOKE ALL ON FUNCTION fn_admin_set_pro_unlimited(uuid, boolean, text, text) FROM PUBLIC, meseid_app;
GRANT EXECUTE ON FUNCTION fn_admin_set_pro_unlimited(uuid, boolean, text, text) TO meseid_system_ctx, meseid_admin_ctx;

-- 2. AI Providers, Models, Presets & Token Usage RLS & Grants
ALTER TABLE ai_providers ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_providers FORCE ROW LEVEL SECURITY;
REVOKE ALL ON ai_providers FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON ai_providers TO meseid_admin_ctx, meseid_system_ctx;

DROP POLICY IF EXISTS admin_all_ai_providers ON ai_providers;
CREATE POLICY admin_all_ai_providers ON ai_providers FOR ALL TO meseid_admin_ctx USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS system_all_ai_providers ON ai_providers;
CREATE POLICY system_all_ai_providers ON ai_providers FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS ai_models_select_all ON ai_models;
CREATE POLICY ai_models_select_all ON ai_models FOR SELECT TO meseid_owner_ctx, meseid_admin_ctx, meseid_system_ctx USING (true);
DROP POLICY IF EXISTS ai_models_admin_all ON ai_models;
CREATE POLICY ai_models_admin_all ON ai_models FOR ALL TO meseid_admin_ctx USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS ai_models_system_all ON ai_models;
CREATE POLICY ai_models_system_all ON ai_models FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true);

GRANT SELECT ON ai_models TO meseid_owner_ctx, meseid_admin_ctx, meseid_system_ctx;
GRANT INSERT, UPDATE, DELETE ON ai_models TO meseid_admin_ctx, meseid_system_ctx;

REVOKE INSERT, UPDATE, DELETE ON ai_model_presets FROM PUBLIC;
GRANT SELECT ON ai_model_presets TO meseid_app, meseid_owner_ctx, meseid_admin_ctx, meseid_system_ctx;
GRANT INSERT, UPDATE, DELETE ON ai_model_presets TO meseid_admin_ctx, meseid_system_ctx;

CALL util_create_owner_policy('token_usage_logs'::regclass);
DROP POLICY IF EXISTS system_ctx_token_usage_logs ON token_usage_logs;
CREATE POLICY system_ctx_token_usage_logs ON token_usage_logs FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS admin_ctx_token_usage_logs ON token_usage_logs;
CREATE POLICY admin_ctx_token_usage_logs ON token_usage_logs FOR SELECT TO meseid_admin_ctx USING (true);

GRANT SELECT ON token_usage_logs TO meseid_owner_ctx;
GRANT SELECT, INSERT ON token_usage_logs TO meseid_system_ctx;
GRANT SELECT (
  id, owner_id, model, feature, input_tokens, output_tokens, total_tokens,
  cost_estimate, provider_cost_usd, billed_cost_usd, billing_mode, is_guardrail,
  latency_ms, status, created_at
) ON token_usage_logs TO meseid_admin_ctx;

REVOKE ALL ON FUNCTION fn_is_ai_provider_active(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION fn_is_ai_provider_active(uuid) TO meseid_owner_ctx, meseid_admin_ctx, meseid_system_ctx;
REVOKE ALL ON FUNCTION fn_count_preset_usage(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION fn_count_preset_usage(text, text) TO meseid_admin_ctx, meseid_system_ctx;

-- 3. Documents, Scheduling, Chat & Moderation RLS & Grants
DO $$
DECLARE
  t regclass;
BEGIN
  FOR t IN SELECT unnest(ARRAY[
    'documents'::regclass,
    'schedules'::regclass,
    'bookings'::regclass,
    'reminders'::regclass,
    'chat_logs'::regclass,
    'conversation_messages'::regclass,
    'unanswered_questions'::regclass,
    'channel_link_codes'::regclass,
    'channel_access_rules'::regclass,
    'moderation_sender_strikes'::regclass,
    'moderation_violation_logs'::regclass
  ]) LOOP
    CALL util_create_owner_policy(t);
  END LOOP;
END;
$$;

DROP POLICY IF EXISTS owner_ctx_document_versions ON document_versions;
CREATE POLICY owner_ctx_document_versions ON document_versions FOR ALL TO meseid_owner_ctx
  USING (EXISTS (SELECT 1 FROM documents d WHERE d.id = document_id AND d.owner_id = (SELECT app_owner_id())))
  WITH CHECK (EXISTS (SELECT 1 FROM documents d WHERE d.id = document_id AND d.owner_id = (SELECT app_owner_id())));

DROP POLICY IF EXISTS owner_ctx_inbound_messages ON inbound_messages;
CREATE POLICY owner_ctx_inbound_messages ON inbound_messages FOR SELECT TO meseid_owner_ctx USING (owner_id = (SELECT app_owner_id()));

DROP POLICY IF EXISTS system_ctx_schedules ON schedules;
CREATE POLICY system_ctx_schedules ON schedules FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS system_ctx_bookings ON bookings;
CREATE POLICY system_ctx_bookings ON bookings FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS system_ctx_reminders ON reminders;
CREATE POLICY system_ctx_reminders ON reminders FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS system_ctx_inbound_messages ON inbound_messages;
CREATE POLICY system_ctx_inbound_messages ON inbound_messages FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS system_ctx_chat_logs ON chat_logs;
CREATE POLICY system_ctx_chat_logs ON chat_logs FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS system_ctx_conversation_messages ON conversation_messages;
CREATE POLICY system_ctx_conversation_messages ON conversation_messages FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS system_ctx_unanswered_questions ON unanswered_questions;
CREATE POLICY system_ctx_unanswered_questions ON unanswered_questions FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS system_ctx_channel_link_codes ON channel_link_codes;
CREATE POLICY system_ctx_channel_link_codes ON channel_link_codes FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS system_ctx_channel_access_rules ON channel_access_rules;
CREATE POLICY system_ctx_channel_access_rules ON channel_access_rules FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS system_ctx_moderation_sender_strikes ON moderation_sender_strikes;
CREATE POLICY system_ctx_moderation_sender_strikes ON moderation_sender_strikes FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS system_ctx_moderation_violation_logs ON moderation_violation_logs;
CREATE POLICY system_ctx_moderation_violation_logs ON moderation_violation_logs FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true);

GRANT SELECT, INSERT, UPDATE, DELETE ON documents, document_versions, schedules, bookings, reminders, channel_link_codes TO meseid_owner_ctx;
GRANT SELECT ON chat_logs, unanswered_questions, inbound_messages TO meseid_owner_ctx;
GRANT UPDATE, DELETE ON unanswered_questions TO meseid_owner_ctx;
GRANT SELECT, INSERT, UPDATE, DELETE ON schedules, bookings, reminders, inbound_messages, chat_logs, unanswered_questions TO meseid_system_ctx;
GRANT SELECT, UPDATE ON channel_link_codes TO meseid_system_ctx;

GRANT SELECT, INSERT, UPDATE, DELETE ON
  conversation_messages, channel_access_rules, moderation_sender_strikes, moderation_violation_logs
TO meseid_owner_ctx, meseid_system_ctx, meseid_app;
GRANT USAGE, SELECT ON SEQUENCE conversation_messages_seq_seq TO meseid_owner_ctx, meseid_system_ctx, meseid_app;

GRANT SELECT ON TABLE moderation_lexicons TO meseid_app, meseid_system_ctx, meseid_owner_ctx;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE moderation_lexicons TO meseid_admin_ctx;

REVOKE ALL ON FUNCTION fn_check_conflict(uuid, timestamptz, timestamptz) FROM PUBLIC, meseid_app;
GRANT EXECUTE ON FUNCTION fn_check_conflict(uuid, timestamptz, timestamptz) TO meseid_owner_ctx, meseid_system_ctx;

-- 4. Operations, Admin Views & Erasure RLS & Grants
DROP POLICY IF EXISTS admin_ctx_system_logs ON system_logs;
CREATE POLICY admin_ctx_system_logs ON system_logs FOR SELECT TO meseid_admin_ctx USING (true);
DROP POLICY IF EXISTS system_ctx_system_logs ON system_logs;
CREATE POLICY system_ctx_system_logs ON system_logs FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS admin_ctx_alerts ON alerts;
CREATE POLICY admin_ctx_alerts ON alerts FOR ALL TO meseid_admin_ctx USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS system_ctx_alerts ON alerts;
CREATE POLICY system_ctx_alerts ON alerts FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS admin_ctx_admin_audit_log_select ON admin_audit_log;
CREATE POLICY admin_ctx_admin_audit_log_select ON admin_audit_log FOR SELECT TO meseid_admin_ctx USING (true);
DROP POLICY IF EXISTS admin_ctx_admin_audit_log_insert ON admin_audit_log;
CREATE POLICY admin_ctx_admin_audit_log_insert ON admin_audit_log FOR INSERT TO meseid_admin_ctx WITH CHECK (true);

GRANT SELECT ON system_logs, v_admin_owners, v_admin_token_usage, v_admin_system_health TO meseid_admin_ctx;
GRANT SELECT, INSERT, UPDATE, DELETE ON alerts TO meseid_admin_ctx;
GRANT SELECT, INSERT ON admin_audit_log TO meseid_admin_ctx;
GRANT SELECT, INSERT ON system_logs TO meseid_system_ctx;
GRANT SELECT, INSERT, UPDATE, DELETE ON alerts TO meseid_system_ctx;

GRANT EXECUTE ON PROCEDURE sp_purge_old_logs(integer), sp_expire_pending_actions() TO meseid_system_ctx, meseid_admin_ctx;

REVOKE ALL ON FUNCTION fn_suspend_owner(uuid, text) FROM PUBLIC, meseid_app;
GRANT EXECUTE ON FUNCTION fn_suspend_owner(uuid, text) TO meseid_admin_ctx;
REVOKE ALL ON FUNCTION fn_unsuspend_owner(uuid, text) FROM PUBLIC, meseid_app;
GRANT EXECUTE ON FUNCTION fn_unsuspend_owner(uuid, text) TO meseid_admin_ctx;
REVOKE ALL ON FUNCTION delete_owner_data(uuid) FROM PUBLIC, meseid_app, meseid_admin_ctx;
GRANT EXECUTE ON FUNCTION delete_owner_data(uuid) TO meseid_owner_ctx, meseid_system_ctx;
