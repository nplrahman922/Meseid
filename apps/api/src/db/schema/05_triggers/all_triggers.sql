-- =============================================================================
-- 05_triggers/all_triggers.sql
-- Central attachment of all triggers and multi-tenant RLS/trigger defaults.
-- =============================================================================

-- 1. Apply Standard Tenant Defaults (updated_at, owner_id immutability, owner_id index, FORCE RLS)
DO $$
DECLARE
  t regclass;
BEGIN
  FOR t IN SELECT unnest(ARRAY[
    -- Tenancy
    'users'::regclass,
    'owners'::regclass,
    'google_connections'::regclass,
    'channel_connections'::regclass,
    'bot_configs'::regclass,
    'knowledge_base'::regclass,
    'knowledge_base_media'::regclass,
    'kb_sheet_sources'::regclass,
    -- Operations & Admin
    'documents'::regclass,
    'document_versions'::regclass,
    'schedules'::regclass,
    'bookings'::regclass,
    'reminders'::regclass,
    'inbound_messages'::regclass,
    'chat_logs'::regclass,
    'conversation_messages'::regclass,
    'unanswered_questions'::regclass,
    'channel_link_codes'::regclass,
    'channel_access_rules'::regclass,
    'moderation_sender_strikes'::regclass,
    'moderation_violation_logs'::regclass,
    'system_logs'::regclass,
    'alerts'::regclass,
    'admin_audit_log'::regclass,
    -- Finance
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
    'finance_tax_payments'::regclass,
    -- Billing & AI
    'plans'::regclass,
    'subscriptions'::regclass,
    'payment_history'::regclass,
    'free_quota_policies'::regclass,
    'credit_wallets'::regclass,
    'credit_topup_lots'::regclass,
    'credit_ledger'::regclass,
    'fx_rates'::regclass,
    'ai_models'::regclass,
    'token_usage_logs'::regclass
  ]) LOOP
    CALL util_apply_tenant_defaults(t);
  END LOOP;
END;
$$;

-- 2. Override Owner Immutability on Anonymizable Fiscal Tables (Allow SET NULL on UU PDP erasure)
DROP TRIGGER IF EXISTS trg_payment_history_owner_immutable ON payment_history;
CREATE TRIGGER trg_payment_history_owner_immutable
BEFORE UPDATE ON payment_history
FOR EACH ROW EXECUTE FUNCTION trigger_prevent_nonnull_owner_id_change();

DROP TRIGGER IF EXISTS trg_credit_ledger_owner_immutable ON credit_ledger;
CREATE TRIGGER trg_credit_ledger_owner_immutable
BEFORE UPDATE ON credit_ledger
FOR EACH ROW EXECUTE FUNCTION trigger_prevent_nonnull_owner_id_change();

-- 3. Tenancy & COA Seeding Trigger
DROP TRIGGER IF EXISTS trg_seed_default_accounts ON owners;
CREATE TRIGGER trg_seed_default_accounts
AFTER INSERT ON owners
FOR EACH ROW EXECUTE FUNCTION on_owner_created_seed_accounts();

-- 4. Finance Integrity & Numbering Triggers
DROP TRIGGER IF EXISTS trg_set_jurnal_umum_number ON jurnal_umum;
CREATE TRIGGER trg_set_jurnal_umum_number
BEFORE INSERT ON jurnal_umum
FOR EACH ROW EXECUTE FUNCTION trigger_set_jurnal_umum_number();

DROP TRIGGER IF EXISTS trg_check_journal_balance_header ON jurnal_umum;
CREATE CONSTRAINT TRIGGER trg_check_journal_balance_header
AFTER INSERT OR UPDATE ON jurnal_umum
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION check_journal_balance();

DROP TRIGGER IF EXISTS trg_check_journal_balance_lines ON jurnal_baris;
CREATE CONSTRAINT TRIGGER trg_check_journal_balance_lines
AFTER INSERT OR UPDATE OR DELETE ON jurnal_baris
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION check_journal_balance();

DROP TRIGGER IF EXISTS trg_prevent_jurnal_umum_mutation ON jurnal_umum;
CREATE TRIGGER trg_prevent_jurnal_umum_mutation
BEFORE UPDATE OR DELETE ON jurnal_umum
FOR EACH ROW EXECUTE FUNCTION trigger_prevent_journal_mutation();

DROP TRIGGER IF EXISTS trg_prevent_jurnal_baris_mutation ON jurnal_baris;
CREATE TRIGGER trg_prevent_jurnal_baris_mutation
BEFORE UPDATE OR DELETE ON jurnal_baris
FOR EACH ROW EXECUTE FUNCTION trigger_prevent_journal_mutation();

DROP TRIGGER IF EXISTS trg_validate_line_owner_consistency ON jurnal_baris;
CREATE TRIGGER trg_validate_line_owner_consistency
BEFORE INSERT ON jurnal_baris
FOR EACH ROW EXECUTE FUNCTION trigger_validate_line_owner_consistency();

-- 5. Append-Only Audit Log & Finance Audit Capture Triggers
DROP TRIGGER IF EXISTS trg_prevent_audit_log_mutation ON audit_log;
CREATE TRIGGER trg_prevent_audit_log_mutation
BEFORE UPDATE OR DELETE ON audit_log
FOR EACH ROW EXECUTE FUNCTION trigger_prevent_audit_log_mutation();

DROP TRIGGER IF EXISTS trg_audit_jurnal_umum ON jurnal_umum;
CREATE TRIGGER trg_audit_jurnal_umum
AFTER INSERT OR UPDATE OR DELETE ON jurnal_umum
FOR EACH ROW EXECUTE FUNCTION trigger_audit_log();

DROP TRIGGER IF EXISTS trg_audit_accounts ON accounts;
CREATE TRIGGER trg_audit_accounts
AFTER INSERT OR UPDATE OR DELETE ON accounts
FOR EACH ROW EXECUTE FUNCTION trigger_audit_log();

DROP TRIGGER IF EXISTS trg_audit_parties ON parties;
CREATE TRIGGER trg_audit_parties
AFTER INSERT OR UPDATE OR DELETE ON parties
FOR EACH ROW EXECUTE FUNCTION trigger_audit_log();

DROP TRIGGER IF EXISTS trg_audit_buku_pembantu ON buku_pembantu;
CREATE TRIGGER trg_audit_buku_pembantu
AFTER INSERT OR UPDATE OR DELETE ON buku_pembantu
FOR EACH ROW EXECUTE FUNCTION trigger_audit_log();

DROP TRIGGER IF EXISTS trg_audit_pending_actions ON pending_actions;
CREATE TRIGGER trg_audit_pending_actions
AFTER INSERT OR UPDATE OR DELETE ON pending_actions
FOR EACH ROW EXECUTE FUNCTION trigger_audit_log();

-- 6. AI, Document Versioning & Admin Audit Triggers
DROP TRIGGER IF EXISTS trg_calc_token_usage_cost ON token_usage_logs;
CREATE TRIGGER trg_calc_token_usage_cost
BEFORE INSERT ON token_usage_logs
FOR EACH ROW EXECUTE FUNCTION trigger_calc_token_usage_cost();

DROP TRIGGER IF EXISTS trg_set_document_version_no ON document_versions;
CREATE TRIGGER trg_set_document_version_no
BEFORE INSERT ON document_versions
FOR EACH ROW EXECUTE FUNCTION trigger_set_document_version_no();

DROP TRIGGER IF EXISTS trg_prevent_admin_audit_log_mutation ON admin_audit_log;
CREATE TRIGGER trg_prevent_admin_audit_log_mutation
BEFORE UPDATE OR DELETE ON admin_audit_log
FOR EACH ROW EXECUTE FUNCTION trigger_prevent_admin_audit_log_mutation();
