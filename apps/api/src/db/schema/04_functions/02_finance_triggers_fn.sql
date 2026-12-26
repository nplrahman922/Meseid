-- =============================================================================
-- 04_functions/02_finance_triggers_fn.sql
-- Trigger functions for automatic COA seeding, double-entry balance checks,
-- journal numbering, immutability guards, and finance audit capture.
-- =============================================================================

-- 1. Automatic Default SAK EMKM COA Seeding for New Owners
CREATE OR REPLACE FUNCTION seed_default_accounts(p_owner_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_btype text;
BEGIN
  SELECT business_type INTO v_btype FROM owners WHERE id = p_owner_id;
  IF v_btype IS NULL THEN
    v_btype := 'lainnya';
  END IF;

  INSERT INTO accounts (owner_id, code, name, type, normal_balance, is_cash, active)
  SELECT p_owner_id, code, name, type, normal_balance, is_cash, true
  FROM default_accounts_template
  WHERE business_type = v_btype
  ON CONFLICT (owner_id, code) DO NOTHING;
END;
$$;

CREATE OR REPLACE FUNCTION on_owner_created_seed_accounts()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  PERFORM seed_default_accounts(NEW.id);
  RETURN NEW;
END;
$$;

-- 2. Journal Balance Validation (DEFERRABLE INITIALLY DEFERRED)
CREATE OR REPLACE FUNCTION check_journal_balance()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_journal_id uuid;
  v_line_count int;
  v_sum_debit numeric(18,2);
  v_sum_credit numeric(18,2);
BEGIN
  IF TG_TABLE_NAME = 'jurnal_umum' THEN
    v_journal_id := NEW.id;
  ELSE
    v_journal_id := COALESCE(NEW.journal_id, OLD.journal_id);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM jurnal_umum WHERE id = v_journal_id) THEN
    RETURN NULL;
  END IF;

  SELECT COUNT(*), COALESCE(SUM(debit), 0.00), COALESCE(SUM(credit), 0.00)
  INTO v_line_count, v_sum_debit, v_sum_credit
  FROM jurnal_baris
  WHERE journal_id = v_journal_id;

  IF v_line_count < 2 THEN
    RAISE EXCEPTION 'Journal % must have at least 2 lines (found %)', v_journal_id, v_line_count;
  END IF;

  IF v_sum_debit <> v_sum_credit THEN
    RAISE EXCEPTION 'Journal % is unbalanced: debit (%) != credit (%)', v_journal_id, v_sum_debit, v_sum_credit;
  END IF;

  IF v_sum_debit <= 0 THEN
    RAISE EXCEPTION 'Journal % total debit/credit must be greater than zero', v_journal_id;
  END IF;

  RETURN NULL;
END;
$$;

-- 3. Posted Journal Immutability Guard (Table Owner Bypass Only)
CREATE OR REPLACE FUNCTION trigger_prevent_journal_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_table_owner oid;
BEGIN
  SELECT relowner INTO v_table_owner FROM pg_class WHERE oid = TG_RELID;
  IF pg_has_role(current_user, v_table_owner, 'MEMBER') THEN
    IF TG_OP = 'DELETE' THEN
      RETURN OLD;
    ELSE
      RETURN NEW;
    END IF;
  END IF;

  RAISE EXCEPTION 'Posted journal records and lines are immutable. Corrections must be made via a reversal journal.';
END;
$$;

-- 4. Line Owner Consistency Validation
CREATE OR REPLACE FUNCTION trigger_validate_line_owner_consistency()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_header_owner_id uuid;
  v_account_owner_id uuid;
BEGIN
  SELECT owner_id INTO v_header_owner_id FROM jurnal_umum WHERE id = NEW.journal_id;
  IF v_header_owner_id IS NULL OR v_header_owner_id <> NEW.owner_id THEN
    RAISE EXCEPTION 'jurnal_baris owner_id (%) does not match jurnal_umum owner_id (%)', NEW.owner_id, v_header_owner_id;
  END IF;

  SELECT owner_id INTO v_account_owner_id FROM accounts WHERE id = NEW.account_id;
  IF v_account_owner_id IS NULL OR v_account_owner_id <> NEW.owner_id THEN
    RAISE EXCEPTION 'jurnal_baris owner_id (%) does not match account owner_id (%)', NEW.owner_id, v_account_owner_id;
  END IF;

  RETURN NEW;
END;
$$;

-- 5. Sequential Human-Readable Journal Number Generator (JU-YYYYMM-0001)
CREATE OR REPLACE FUNCTION trigger_set_jurnal_umum_number()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_ym text;
  v_max_seq integer;
BEGIN
  IF NEW.journal_number IS NULL OR trim(NEW.journal_number) = '' THEN
    v_ym := to_char(COALESCE(NEW.tx_date, CURRENT_DATE), 'YYYYMM');
    PERFORM pg_advisory_xact_lock(hashtext('ju_num:' || NEW.owner_id::text || ':' || v_ym));

    SELECT COALESCE(
      MAX(NULLIF(substring(journal_number FROM '([0-9]+)$'), '')::integer),
      0
    ) INTO v_max_seq
    FROM jurnal_umum
    WHERE owner_id = NEW.owner_id
      AND journal_number LIKE ('JU-' || v_ym || '-%');

    NEW.journal_number := 'JU-' || v_ym || '-' || lpad((v_max_seq + 1)::text, 4, '0');
  END IF;
  RETURN NEW;
END;
$$;

-- 6. Append-Only Audit Log Protection & Automatic Capture
CREATE OR REPLACE FUNCTION trigger_prevent_audit_log_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_table_owner oid;
BEGIN
  SELECT relowner INTO v_table_owner FROM pg_class WHERE oid = TG_RELID;
  IF pg_has_role(current_user, v_table_owner, 'MEMBER') THEN
    IF TG_OP = 'DELETE' THEN
      RETURN OLD;
    ELSE
      RETURN NEW;
    END IF;
  END IF;

  RAISE EXCEPTION 'audit_log is append-only and cannot be updated or deleted.';
END;
$$;

CREATE OR REPLACE FUNCTION trigger_audit_log()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_owner_id uuid;
  v_user_id uuid;
  v_record_id uuid;
  v_details jsonb;
BEGIN
  v_owner_id := app_owner_id();
  v_user_id := app_user_id();

  IF TG_OP = 'DELETE' THEN
    v_record_id := OLD.id;
    v_owner_id := COALESCE(v_owner_id, OLD.owner_id);
    v_details := jsonb_build_object('operation', TG_OP, 'old_id', OLD.id);
  ELSE
    v_record_id := NEW.id;
    v_owner_id := COALESCE(v_owner_id, NEW.owner_id);
    IF TG_TABLE_NAME = 'jurnal_umum' THEN
      v_details := jsonb_build_object('description', NEW.description, 'source', NEW.source, 'kind', NEW.kind);
    ELSIF TG_TABLE_NAME = 'jurnal_baris' THEN
      v_details := jsonb_build_object('journal_id', NEW.journal_id, 'account_id', NEW.account_id, 'debit', NEW.debit, 'credit', NEW.credit);
    ELSIF TG_TABLE_NAME = 'accounts' THEN
      v_details := jsonb_build_object('code', NEW.code, 'name', NEW.name, 'type', NEW.type);
    ELSIF TG_TABLE_NAME = 'parties' THEN
      v_details := jsonb_build_object('name', NEW.name, 'type', NEW.type);
    ELSE
      v_details := jsonb_build_object('operation', TG_OP);
    END IF;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM owners WHERE id = v_owner_id) THEN
    RETURN NULL;
  END IF;

  INSERT INTO audit_log (owner_id, user_id, action, table_name, record_id, details)
  VALUES (v_owner_id, v_user_id, TG_OP, TG_TABLE_NAME, v_record_id, v_details);

  RETURN NULL;
END;
$$;
