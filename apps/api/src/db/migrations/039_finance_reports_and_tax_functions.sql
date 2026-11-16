-- Migration: 039_finance_reports_and_tax_functions.sql
-- Description: Financial reporting core fixes & asset/evidence views: self-balancing balance sheet,
--              dated trial balance, fixed assets schedule, and transaction evidence audit view.

-- 1. Update fn_balance_sheet to include synthetic Current Period Earnings so Aset = Liabilitas + Ekuitas always balances
CREATE OR REPLACE FUNCTION fn_balance_sheet(
  p_owner_id uuid,
  p_as_of date
)
RETURNS TABLE (
  account_code text,
  account_name text,
  account_type text,
  amount numeric(18,2)
)
LANGUAGE plpgsql
SECURITY INVOKER
STABLE
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_net_earnings numeric(18,2);
BEGIN
  IF NULLIF(current_setting('role', true), 'none') = 'meseid_owner_ctx' AND p_owner_id IS DISTINCT FROM app_owner_id() THEN
    RAISE EXCEPTION 'Access denied: caller does not match owner_id';
  END IF;

  SELECT COALESCE(SUM(
    CASE
      WHEN a.type = 'revenue' THEN (jb.credit - jb.debit)
      WHEN a.type = 'expense' THEN -(jb.debit - jb.credit)
      ELSE 0.00
    END
  ), 0.00)
  INTO v_net_earnings
  FROM accounts a
  JOIN jurnal_baris jb ON jb.account_id = a.id
  JOIN jurnal_umum ju ON ju.id = jb.journal_id
  WHERE a.owner_id = p_owner_id
    AND a.type IN ('revenue', 'expense')
    AND ju.tx_date <= p_as_of;

  RETURN QUERY
  SELECT
    a.code AS account_code,
    a.name AS account_name,
    a.type AS account_type,
    (CASE
      WHEN a.type = 'asset' THEN COALESCE(SUM(jb.debit - jb.credit), 0.00)
      WHEN a.type IN ('liability', 'equity') THEN COALESCE(SUM(jb.credit - jb.debit), 0.00)
      ELSE 0.00
    END)::numeric(18,2) AS amount
  FROM accounts a
  LEFT JOIN (
    jurnal_baris jb
    JOIN jurnal_umum ju ON ju.id = jb.journal_id AND ju.tx_date <= p_as_of
  ) ON jb.account_id = a.id
  WHERE a.owner_id = p_owner_id
    AND a.type IN ('asset', 'liability', 'equity')
  GROUP BY a.id, a.code, a.name, a.type

  UNION ALL

  SELECT
    '3900-LABA'::text AS account_code,
    'Laba (Rugi) Periode Berjalan'::text AS account_name,
    'equity'::text AS account_type,
    COALESCE(v_net_earnings, 0.00)::numeric(18,2) AS amount

  ORDER BY account_type ASC, account_code ASC;
END;
$$;

-- 2. Dated Trial Balance Function (fixes neraca_saldo view lacking date parameters)
CREATE OR REPLACE FUNCTION fn_trial_balance(
  p_owner_id uuid,
  p_from date,
  p_to date
)
RETURNS TABLE (
  account_code text,
  account_name text,
  account_type text,
  normal_balance text,
  opening_balance numeric(18,2),
  period_debit numeric(18,2),
  period_credit numeric(18,2),
  ending_balance numeric(18,2)
)
LANGUAGE plpgsql
SECURITY INVOKER
STABLE
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NULLIF(current_setting('role', true), 'none') = 'meseid_owner_ctx' AND p_owner_id IS DISTINCT FROM app_owner_id() THEN
    RAISE EXCEPTION 'Access denied: caller does not match owner_id';
  END IF;

  RETURN QUERY
  SELECT
    a.code AS account_code,
    a.name AS account_name,
    a.type AS account_type,
    a.normal_balance,
    COALESCE(SUM(
      CASE
        WHEN ju.tx_date < p_from AND a.normal_balance = 'debit' THEN (jb.debit - jb.credit)
        WHEN ju.tx_date < p_from AND a.normal_balance = 'credit' THEN (jb.credit - jb.debit)
        ELSE 0.00
      END
    ), 0.00)::numeric(18,2) AS opening_balance,
    COALESCE(SUM(CASE WHEN ju.tx_date BETWEEN p_from AND p_to THEN jb.debit ELSE 0.00 END), 0.00)::numeric(18,2) AS period_debit,
    COALESCE(SUM(CASE WHEN ju.tx_date BETWEEN p_from AND p_to THEN jb.credit ELSE 0.00 END), 0.00)::numeric(18,2) AS period_credit,
    COALESCE(SUM(
      CASE
        WHEN ju.tx_date <= p_to AND a.normal_balance = 'debit' THEN (jb.debit - jb.credit)
        WHEN ju.tx_date <= p_to AND a.normal_balance = 'credit' THEN (jb.credit - jb.debit)
        ELSE 0.00
      END
    ), 0.00)::numeric(18,2) AS ending_balance
  FROM accounts a
  LEFT JOIN (
    jurnal_baris jb
    JOIN jurnal_umum ju ON ju.id = jb.journal_id
  ) ON jb.account_id = a.id
  WHERE a.owner_id = p_owner_id
  GROUP BY a.id, a.code, a.name, a.type, a.normal_balance
  ORDER BY a.code ASC;
END;
$$;

-- 3. Fixed Assets Schedule Function & Current View (Buku Aset Tetap & Penyusutan)
CREATE OR REPLACE FUNCTION fn_fixed_assets_schedule(
  p_owner_id uuid,
  p_as_of date DEFAULT CURRENT_DATE
)
RETURNS TABLE (
  asset_id uuid,
  asset_code text,
  asset_name text,
  category text,
  account_code text,
  acquisition_date date,
  acquisition_cost numeric(18,2),
  residual_value numeric(18,2),
  useful_life_months integer,
  depreciation_method text,
  monthly_depreciation numeric(18,2),
  elapsed_months integer,
  accumulated_depreciation numeric(18,2),
  book_value numeric(18,2),
  status text
)
LANGUAGE plpgsql
SECURITY INVOKER
STABLE
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NULLIF(current_setting('role', true), 'none') = 'meseid_owner_ctx' AND p_owner_id IS DISTINCT FROM app_owner_id() THEN
    RAISE EXCEPTION 'Access denied: caller does not match owner_id';
  END IF;

  RETURN QUERY
  WITH calc AS (
    SELECT
      fa.id AS asset_id,
      fa.asset_code,
      fa.asset_name,
      fa.category,
      a.code AS account_code,
      fa.acquisition_date,
      fa.acquisition_cost,
      fa.residual_value,
      fa.useful_life_months,
      fa.depreciation_method,
      (CASE
        WHEN fa.depreciation_method = 'straight_line' AND fa.useful_life_months > 0
          THEN ROUND((fa.acquisition_cost - fa.residual_value) / fa.useful_life_months, 2)
        ELSE 0.00
      END)::numeric(18,2) AS monthly_depreciation,
      LEAST(
        fa.useful_life_months,
        GREATEST(
          0,
          (
            (EXTRACT(YEAR FROM age(LEAST(p_as_of, COALESCE(fa.disposal_date, p_as_of)), fa.acquisition_date))::int * 12)
            + EXTRACT(MONTH FROM age(LEAST(p_as_of, COALESCE(fa.disposal_date, p_as_of)), fa.acquisition_date))::int
          )
        )
      )::integer AS elapsed_months,
      fa.status
    FROM fixed_assets fa
    JOIN accounts a ON a.id = fa.account_id
    WHERE fa.owner_id = p_owner_id
      AND fa.acquisition_date <= p_as_of
  )
  SELECT
    c.asset_id,
    c.asset_code,
    c.asset_name,
    c.category,
    c.account_code,
    c.acquisition_date,
    c.acquisition_cost,
    c.residual_value,
    c.useful_life_months,
    c.depreciation_method,
    c.monthly_depreciation,
    c.elapsed_months,
    LEAST(c.acquisition_cost - c.residual_value, ROUND(c.monthly_depreciation * c.elapsed_months, 2))::numeric(18,2) AS accumulated_depreciation,
    (c.acquisition_cost - LEAST(c.acquisition_cost - c.residual_value, ROUND(c.monthly_depreciation * c.elapsed_months, 2)))::numeric(18,2) AS book_value,
    c.status
  FROM calc c
  ORDER BY c.asset_code ASC;
END;
$$;

CREATE OR REPLACE VIEW buku_aset_tetap WITH (security_invoker = true) AS
SELECT
  fa.id AS asset_id,
  fa.owner_id,
  fa.asset_code,
  fa.asset_name,
  fa.category,
  a.code AS account_code,
  fa.acquisition_date,
  fa.acquisition_cost,
  fa.residual_value,
  fa.useful_life_months,
  fa.depreciation_method,
  CASE
    WHEN fa.depreciation_method = 'straight_line' AND fa.useful_life_months > 0
      THEN ROUND((fa.acquisition_cost - fa.residual_value) / fa.useful_life_months, 2)
    ELSE 0.00
  END AS monthly_depreciation,
  fa.status,
  fa.disposal_date,
  fa.notes
FROM fixed_assets fa
JOIN accounts a ON a.id = fa.account_id;

-- 4. Transaction Evidence Audit View (Manajemen Bukti Transaksi)
CREATE OR REPLACE VIEW manajemen_bukti_transaksi WITH (security_invoker = true) AS
SELECT
  ju.id AS journal_id,
  ju.owner_id,
  ju.journal_number,
  ju.tx_date,
  ju.description,
  ju.source,
  ju.channel AS journal_channel,
  ju.kind,
  (SELECT COALESCE(SUM(jb.debit), 0.00) FROM jurnal_baris jb WHERE jb.journal_id = ju.id) AS journal_amount,
  te.id AS evidence_id,
  te.evidence_type,
  te.channel AS evidence_channel,
  te.merchant_name,
  te.receipt_no,
  te.receipt_date,
  te.receipt_amount,
  (
    (SELECT COALESCE(SUM(jb.debit), 0.00) FROM jurnal_baris jb WHERE jb.journal_id = ju.id)
    - COALESCE(te.receipt_amount, 0.00)
  ) AS amount_variance,
  te.ocr_confidence,
  COALESCE(te.verification_status, 'missing_receipt') AS verification_status,
  d.id AS document_id,
  d.title AS document_title,
  d.drive_file_id
FROM jurnal_umum ju
LEFT JOIN transaction_evidences te ON te.journal_id = ju.id
LEFT JOIN documents d ON d.id = te.document_id;

-- 5. Grants to meseid_owner_ctx
GRANT SELECT ON buku_aset_tetap, manajemen_bukti_transaksi TO meseid_owner_ctx;

GRANT EXECUTE ON FUNCTION
  fn_balance_sheet(uuid, date),
  fn_trial_balance(uuid, date, date),
  fn_fixed_assets_schedule(uuid, date)
TO meseid_owner_ctx;
