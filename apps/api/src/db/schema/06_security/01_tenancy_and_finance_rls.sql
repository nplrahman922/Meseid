-- =============================================================================
-- 06_security/01_tenancy_and_finance_rls.sql
-- Role inheritance, RLS policies, and least-privilege grants for Tenancy,
-- Finance, Audit Log, and related views/functions.
-- =============================================================================

-- 1. Role Inheritance & Session Helper Grants
GRANT meseid_system_ctx TO meseid_app WITH INHERIT TRUE;
ALTER ROLE meseid_app INHERIT;

GRANT EXECUTE ON FUNCTION app_owner_id() TO PUBLIC;
GRANT EXECUTE ON FUNCTION app_user_id() TO PUBLIC;

-- 2. Tenancy RLS Policies
DO $$
DECLARE
  t regclass;
BEGIN
  FOR t IN SELECT unnest(ARRAY[
    'google_connections'::regclass,
    'channel_connections'::regclass,
    'bot_configs'::regclass,
    'knowledge_base'::regclass,
    'knowledge_base_media'::regclass,
    'kb_sheet_sources'::regclass
  ]) LOOP
    CALL util_create_owner_policy(t);
  END LOOP;
END;
$$;

-- Users
DROP POLICY IF EXISTS owner_ctx_users ON users;
CREATE POLICY owner_ctx_users ON users
  FOR ALL TO meseid_owner_ctx
  USING (id = (SELECT app_user_id()))
  WITH CHECK (id = (SELECT app_user_id()));

DROP POLICY IF EXISTS admin_ctx_users ON users;
CREATE POLICY admin_ctx_users ON users FOR SELECT TO meseid_admin_ctx USING (true);

DROP POLICY IF EXISTS system_ctx_users ON users;
CREATE POLICY system_ctx_users ON users FOR SELECT TO meseid_system_ctx USING (true);

-- Owners
DROP POLICY IF EXISTS owner_ctx_owners ON owners;
CREATE POLICY owner_ctx_owners ON owners
  FOR ALL TO meseid_owner_ctx
  USING (id = (SELECT app_owner_id()))
  WITH CHECK (id = (SELECT app_owner_id()));

DROP POLICY IF EXISTS admin_ctx_owners ON owners;
CREATE POLICY admin_ctx_owners ON owners FOR SELECT TO meseid_admin_ctx USING (true);

DROP POLICY IF EXISTS admin_ctx_owners_update ON owners;
CREATE POLICY admin_ctx_owners_update ON owners FOR UPDATE TO meseid_admin_ctx USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS system_ctx_owners ON owners;
CREATE POLICY system_ctx_owners ON owners FOR SELECT TO meseid_system_ctx USING (true);

-- Google Connections (Admin metadata-only; System background sync)
DROP POLICY IF EXISTS admin_ctx_google_connections_metadata ON google_connections;
CREATE POLICY admin_ctx_google_connections_metadata ON google_connections
  FOR SELECT TO meseid_admin_ctx USING (true);

DROP POLICY IF EXISTS system_ctx_google_connections_select ON google_connections;
CREATE POLICY system_ctx_google_connections_select ON google_connections
  FOR SELECT TO meseid_system_ctx USING (true);

DROP POLICY IF EXISTS system_ctx_google_connections_update ON google_connections;
CREATE POLICY system_ctx_google_connections_update ON google_connections
  FOR UPDATE TO meseid_system_ctx USING (true) WITH CHECK (true);

-- Channel Connections, Bot Configs, Knowledge Base & Media (System & Admin)
DROP POLICY IF EXISTS admin_ctx_channel_connections ON channel_connections;
CREATE POLICY admin_ctx_channel_connections ON channel_connections
  FOR SELECT TO meseid_admin_ctx USING (true);

DROP POLICY IF EXISTS system_ctx_channel_connections ON channel_connections;
CREATE POLICY system_ctx_channel_connections ON channel_connections
  FOR SELECT TO meseid_system_ctx USING (true);

DROP POLICY IF EXISTS system_ctx_bot_configs ON bot_configs;
CREATE POLICY system_ctx_bot_configs ON bot_configs
  FOR SELECT TO meseid_system_ctx USING (true);

DROP POLICY IF EXISTS system_ctx_knowledge_base ON knowledge_base;
CREATE POLICY system_ctx_knowledge_base ON knowledge_base
  FOR SELECT TO meseid_system_ctx USING (true);

DROP POLICY IF EXISTS system_ctx_knowledge_base_media ON knowledge_base_media;
CREATE POLICY system_ctx_knowledge_base_media ON knowledge_base_media
  FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS system_ctx_kb_sheet_sources ON kb_sheet_sources;
CREATE POLICY system_ctx_kb_sheet_sources ON kb_sheet_sources
  FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true);

-- 3. Tenancy Grants
GRANT SELECT, UPDATE ON users, owners TO meseid_owner_ctx;
GRANT SELECT, INSERT, UPDATE, DELETE ON
  google_connections, channel_connections, bot_configs, knowledge_base, knowledge_base_media, kb_sheet_sources
TO meseid_owner_ctx;

GRANT SELECT ON users, owners TO meseid_admin_ctx;
GRANT SELECT (id, business_name, business_type, timezone, status, suspended_reason, created_at, updated_at) ON owners TO meseid_admin_ctx;
GRANT UPDATE (status, suspended_reason, updated_at) ON owners TO meseid_admin_ctx;
GRANT SELECT (id, owner_id, status, scopes, updated_at) ON google_connections TO meseid_admin_ctx;
GRANT SELECT (id, owner_id, channel, status) ON channel_connections TO meseid_admin_ctx;

GRANT SELECT ON users, owners, channel_connections, bot_configs, knowledge_base TO meseid_system_ctx;
GRANT SELECT, UPDATE ON google_connections TO meseid_system_ctx;
GRANT SELECT, INSERT, UPDATE, DELETE ON knowledge_base_media, kb_sheet_sources TO meseid_system_ctx;

REVOKE ALL ON FUNCTION resolve_channel_identity(text, text) FROM PUBLIC, meseid_app;
GRANT EXECUTE ON FUNCTION resolve_channel_identity(text, text) TO meseid_system_ctx;

-- 4. Finance & Audit Log RLS Policies
ALTER TABLE audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_log FORCE ROW LEVEL SECURITY;

DO $$
DECLARE
  t regclass;
BEGIN
  FOR t IN SELECT unnest(ARRAY[
    'accounts'::regclass,
    'parties'::regclass,
    'jurnal_umum'::regclass,
    'jurnal_baris'::regclass,
    'buku_pembantu'::regclass,
    'pending_actions'::regclass,
    'fixed_assets'::regclass,
    'transaction_evidences'::regclass,
    'finance_sheet_bindings'::regclass,
    'finance_sheet_row_map'::regclass,
    'finance_tax_payments'::regclass
  ]) LOOP
    CALL util_create_owner_policy(t);
  END LOOP;
END;
$$;

DROP POLICY IF EXISTS owner_ctx_audit_log ON audit_log;
CREATE POLICY owner_ctx_audit_log ON audit_log
  FOR SELECT TO meseid_owner_ctx
  USING (owner_id = (SELECT app_owner_id()));

DROP POLICY IF EXISTS admin_ctx_audit_log ON audit_log;
CREATE POLICY admin_ctx_audit_log ON audit_log
  FOR SELECT TO meseid_admin_ctx USING (true);

DROP POLICY IF EXISTS system_ctx_pending_actions ON pending_actions;
CREATE POLICY system_ctx_pending_actions ON pending_actions
  FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS system_ctx_finance_sheet_bindings ON finance_sheet_bindings;
CREATE POLICY system_ctx_finance_sheet_bindings ON finance_sheet_bindings
  FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS system_ctx_finance_sheet_row_map ON finance_sheet_row_map;
CREATE POLICY system_ctx_finance_sheet_row_map ON finance_sheet_row_map
  FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS system_ctx_finance_tax_payments ON finance_tax_payments;
CREATE POLICY system_ctx_finance_tax_payments ON finance_tax_payments
  FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true);

-- 5. Finance & Audit Grants
GRANT SELECT, INSERT, UPDATE, DELETE ON
  accounts, parties, buku_pembantu, pending_actions,
  fixed_assets, transaction_evidences,
  finance_sheet_bindings, finance_sheet_row_map, finance_tax_payments
TO meseid_owner_ctx;

GRANT SELECT, INSERT ON jurnal_umum, jurnal_baris TO meseid_owner_ctx;

GRANT SELECT ON
  audit_log, buku_besar, neraca_saldo, buku_kas, subledger_aging,
  buku_aset_tetap, manajemen_bukti_transaksi
TO meseid_owner_ctx;

GRANT EXECUTE ON FUNCTION
  fn_post_journal(uuid, jsonb, jsonb),
  fn_reverse_journal(uuid, uuid, text),
  fn_confirm_pending_action(uuid),
  fn_income_statement(uuid, date, date),
  fn_balance_sheet(uuid, date),
  fn_trial_balance(uuid, date, date),
  fn_fixed_assets_schedule(uuid, date),
  fn_financial_ratios(uuid, date, date),
  fn_monthly_revenue_breakdown(uuid, date, date),
  fn_spt_annual_summary(uuid, integer)
TO meseid_owner_ctx;

GRANT SELECT ON audit_log TO meseid_admin_ctx;

GRANT SELECT, INSERT, UPDATE ON pending_actions TO meseid_system_ctx;
GRANT SELECT, INSERT, UPDATE, DELETE ON
  finance_sheet_bindings, finance_sheet_row_map, finance_tax_payments
TO meseid_system_ctx;
