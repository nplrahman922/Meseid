-- Migration: 043_finance_tax_payments.sql
-- Description: Fase 2 MCP Dokumen — tabel status setor pajak PP 55 & NTPN per bulan/tahun,
--              serta dukungan kolom channel pada fn_post_journal.

-- 1. Tabel Pembayaran Pajak & Catatan NTPN per Masa Pajak (Template 04 Helper_SPT_Tahunan)
CREATE TABLE IF NOT EXISTS finance_tax_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  tax_year integer NOT NULL CHECK (tax_year BETWEEN 2020 AND 2100),
  month_no integer NOT NULL CHECK (month_no BETWEEN 1 AND 12),
  payment_status text NOT NULL DEFAULT 'unpaid' CHECK (
    payment_status IN ('unpaid', 'paid', 'exempt_under_500m')
  ),
  ntpn_code text,
  paid_amount numeric(18,2) CHECK (paid_amount IS NULL OR paid_amount >= 0),
  paid_at date,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_finance_tax_payments_owner_period UNIQUE (owner_id, tax_year, month_no)
);

-- 2. Terapkan Tenant Defaults, RLS Multi-Tenant, & Grants
CALL util_apply_tenant_defaults('finance_tax_payments'::regclass);
CALL util_create_owner_policy('finance_tax_payments'::regclass);

DROP POLICY IF EXISTS system_ctx_finance_tax_payments ON finance_tax_payments;
CREATE POLICY system_ctx_finance_tax_payments ON finance_tax_payments
  FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true);

GRANT SELECT, INSERT, UPDATE, DELETE ON finance_tax_payments TO meseid_owner_ctx;
GRANT SELECT, INSERT, UPDATE, DELETE ON finance_tax_payments TO meseid_system_ctx;

-- 3. Perbarui fn_post_journal agar meneruskan kolom channel ('whatsapp' | 'telegram' | 'dashboard')
CREATE OR REPLACE FUNCTION fn_post_journal(
  p_owner_id uuid,
  p_header jsonb,
  p_lines jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_journal_id uuid;
  v_tx_date date;
  v_description text;
  v_source text;
  v_source_ref text;
  v_kind text;
  v_channel text;
  v_created_by uuid;
  v_line jsonb;
  v_line_id uuid;
  v_account_id uuid;
  v_debit numeric(18,2);
  v_credit numeric(18,2);
  v_memo text;
  v_party_id uuid;
  v_due_date date;
  v_line_amount numeric(18,2);
  v_sum_debit numeric(18,2);
  v_sum_credit numeric(18,2);
  v_caller_role text;
BEGIN
  v_caller_role := COALESCE(NULLIF(current_setting('role', true), 'none'), SESSION_USER);
  IF v_caller_role = 'meseid_owner_ctx' AND p_owner_id IS DISTINCT FROM app_owner_id() THEN
    RAISE EXCEPTION 'Access denied: caller does not match owner_id';
  END IF;

  v_tx_date := COALESCE((p_header->>'tx_date')::date, CURRENT_DATE);
  v_description := p_header->>'description';
  v_source := COALESCE(p_header->>'source', 'manual');
  v_source_ref := p_header->>'source_ref';
  v_kind := COALESCE(p_header->>'kind', 'normal');
  v_channel := COALESCE(NULLIF(p_header->>'channel', ''), 'dashboard');
  v_created_by := COALESCE(app_user_id(), NULLIF(p_header->>'created_by', '')::uuid);

  IF v_description IS NULL OR trim(v_description) = '' THEN
    RAISE EXCEPTION 'Journal description is required';
  END IF;

  IF jsonb_array_length(p_lines) < 2 THEN
    RAISE EXCEPTION 'Journal must contain at least 2 lines';
  END IF;

  INSERT INTO jurnal_umum (
    owner_id, tx_date, description, source, source_ref, kind, channel, created_by
  )
  VALUES (
    p_owner_id, v_tx_date, v_description, v_source, v_source_ref, v_kind, v_channel, v_created_by
  )
  RETURNING id INTO v_journal_id;

  FOR v_line IN SELECT * FROM jsonb_array_elements(p_lines)
  LOOP
    v_account_id := (v_line->>'account_id')::uuid;
    v_debit := COALESCE((v_line->>'debit')::numeric(18,2), 0.00);
    v_credit := COALESCE((v_line->>'credit')::numeric(18,2), 0.00);
    v_memo := v_line->>'memo';
    v_party_id := NULLIF(v_line->>'party_id', '')::uuid;
    v_due_date := (v_line->>'due_date')::date;

    IF v_account_id IS NULL THEN
      RAISE EXCEPTION 'Line account_id cannot be null';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM accounts WHERE id = v_account_id AND owner_id = p_owner_id) THEN
      RAISE EXCEPTION 'Account % does not belong to owner % or does not exist', v_account_id, p_owner_id;
    END IF;

    INSERT INTO jurnal_baris (
      journal_id, owner_id, account_id, debit, credit, memo
    )
    VALUES (
      v_journal_id, p_owner_id, v_account_id, v_debit, v_credit, v_memo
    )
    RETURNING id INTO v_line_id;

    IF v_party_id IS NOT NULL THEN
      IF NOT EXISTS (SELECT 1 FROM parties WHERE id = v_party_id AND owner_id = p_owner_id) THEN
        RAISE EXCEPTION 'Party % does not belong to owner % or does not exist', v_party_id, p_owner_id;
      END IF;

      v_line_amount := GREATEST(v_debit, v_credit);
      INSERT INTO buku_pembantu (
        owner_id, party_id, journal_line_id, due_date, amount, settled_amount, status
      )
      VALUES (
        p_owner_id, v_party_id, v_line_id, v_due_date, v_line_amount, 0.00, 'unpaid'
      );
    END IF;
  END LOOP;

  SELECT COALESCE(SUM(debit), 0.00), COALESCE(SUM(credit), 0.00)
  INTO v_sum_debit, v_sum_credit
  FROM jurnal_baris
  WHERE journal_id = v_journal_id;

  IF v_sum_debit <> v_sum_credit OR v_sum_debit <= 0 THEN
    RAISE EXCEPTION 'Journal % lines are unbalanced: debit (%) != credit (%)', v_journal_id, v_sum_debit, v_sum_credit;
  END IF;

  RETURN v_journal_id;
END;
$$;

GRANT EXECUTE ON FUNCTION fn_post_journal(uuid, jsonb, jsonb) TO meseid_owner_ctx;
