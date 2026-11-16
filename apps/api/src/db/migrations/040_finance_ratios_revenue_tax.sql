-- Migration: 040_finance_ratios_revenue_tax.sql
-- Description: Financial ratio reporting (Debt-to-Equity), monthly revenue breakdown,
--              and annual SPT tax helper functions (PP 55/2022 UMKM 0.5%).

-- 1. Debt-to-Equity & Financial Ratios Function
CREATE OR REPLACE FUNCTION fn_financial_ratios(
  p_owner_id uuid,
  p_from date,
  p_to date
)
RETURNS TABLE (
  total_assets numeric(18,2),
  cash_and_bank numeric(18,2),
  total_liabilities numeric(18,2),
  total_equity numeric(18,2),
  period_revenue numeric(18,2),
  period_expense numeric(18,2),
  period_net_profit numeric(18,2),
  debt_to_equity_ratio numeric(10,4),
  debt_to_asset_ratio numeric(10,4),
  net_profit_margin_pct numeric(8,2),
  der_health_status text
)
LANGUAGE plpgsql
SECURITY INVOKER
STABLE
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_assets numeric(18,2);
  v_cash numeric(18,2);
  v_liabilities numeric(18,2);
  v_equity numeric(18,2);
  v_rev numeric(18,2);
  v_exp numeric(18,2);
  v_net numeric(18,2);
  v_der numeric(10,4);
BEGIN
  IF NULLIF(current_setting('role', true), 'none') = 'meseid_owner_ctx' AND p_owner_id IS DISTINCT FROM app_owner_id() THEN
    RAISE EXCEPTION 'Access denied: caller does not match owner_id';
  END IF;

  SELECT
    COALESCE(SUM(CASE WHEN bs.account_type = 'asset' THEN bs.amount ELSE 0.00 END), 0.00),
    COALESCE(SUM(CASE WHEN bs.account_type = 'liability' THEN bs.amount ELSE 0.00 END), 0.00),
    COALESCE(SUM(CASE WHEN bs.account_type = 'equity' THEN bs.amount ELSE 0.00 END), 0.00)
  INTO v_assets, v_liabilities, v_equity
  FROM fn_balance_sheet(p_owner_id, p_to) bs;

  SELECT COALESCE(SUM(jb.debit - jb.credit), 0.00)
  INTO v_cash
  FROM accounts a
  JOIN jurnal_baris jb ON jb.account_id = a.id
  JOIN jurnal_umum ju ON ju.id = jb.journal_id
  WHERE a.owner_id = p_owner_id
    AND a.is_cash = true
    AND ju.tx_date <= p_to;

  SELECT
    COALESCE(SUM(CASE WHEN inc.account_type = 'revenue' THEN inc.amount ELSE 0.00 END), 0.00),
    COALESCE(SUM(CASE WHEN inc.account_type = 'expense' THEN inc.amount ELSE 0.00 END), 0.00)
  INTO v_rev, v_exp
  FROM fn_income_statement(p_owner_id, p_from, p_to) inc;

  v_net := v_rev - v_exp;
  v_der := CASE WHEN v_equity > 0 THEN ROUND(v_liabilities / v_equity, 4)::numeric(10,4) ELSE NULL END;

  RETURN QUERY SELECT
    v_assets,
    v_cash,
    v_liabilities,
    v_equity,
    v_rev,
    v_exp,
    v_net,
    v_der,
    CASE WHEN v_assets > 0 THEN ROUND(v_liabilities / v_assets, 4)::numeric(10,4) ELSE NULL END,
    CASE WHEN v_rev > 0 THEN ROUND((v_net / v_rev) * 100, 2)::numeric(8,2) ELSE 0.00::numeric(8,2) END,
    CASE
      WHEN v_equity <= 0 THEN 'ekuitas_negatif'
      WHEN v_der <= 1.0 THEN 'sehat'
      WHEN v_der <= 2.0 THEN 'waspada'
      ELSE 'berisiko'
    END;
END;
$$;

-- 2. Monthly Revenue Breakdown Function (Laporan Pendapatan Bulanan)
CREATE OR REPLACE FUNCTION fn_monthly_revenue_breakdown(
  p_owner_id uuid,
  p_from date,
  p_to date
)
RETURNS TABLE (
  tx_date date,
  journal_number text,
  account_code text,
  account_name text,
  channel text,
  description text,
  revenue_amount numeric(18,2)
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
    ju.tx_date,
    ju.journal_number,
    a.code AS account_code,
    a.name AS account_name,
    ju.channel,
    ju.description,
    (jb.credit - jb.debit)::numeric(18,2) AS revenue_amount
  FROM jurnal_baris jb
  JOIN jurnal_umum ju ON ju.id = jb.journal_id
  JOIN accounts a ON a.id = jb.account_id
  WHERE ju.owner_id = p_owner_id
    AND a.type = 'revenue'
    AND ju.tx_date BETWEEN p_from AND p_to
  ORDER BY ju.tx_date ASC, ju.created_at ASC, a.code ASC;
END;
$$;

-- 3. Annual SPT Tax Helper Function (Rekap Omzet 12 Bulan & Estimasi PPh Final 0.5% PP 55/2022)
CREATE OR REPLACE FUNCTION fn_spt_annual_summary(
  p_owner_id uuid,
  p_tax_year integer
)
RETURNS TABLE (
  month_no integer,
  month_start date,
  gross_revenue numeric(18,2),
  cumulative_gross_revenue numeric(18,2),
  taxpayer_type text,
  taxable_revenue numeric(18,2),
  tax_rate numeric(6,4),
  estimated_pph_final numeric(18,2)
)
LANGUAGE plpgsql
SECURITY INVOKER
STABLE
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_tax_type text;
BEGIN
  IF NULLIF(current_setting('role', true), 'none') = 'meseid_owner_ctx' AND p_owner_id IS DISTINCT FROM app_owner_id() THEN
    RAISE EXCEPTION 'Access denied: caller does not match owner_id';
  END IF;

  SELECT o.taxpayer_type INTO v_tax_type
  FROM owners o
  WHERE o.id = p_owner_id;

  v_tax_type := COALESCE(v_tax_type, 'umkm_pp55_final');

  RETURN QUERY
  WITH months AS (
    SELECT gs AS m_no, make_date(p_tax_year, gs, 1) AS m_start
    FROM generate_series(1, 12) AS gs
  ),
  monthly_rev AS (
    SELECT
      m.m_no,
      m.m_start,
      COALESCE(SUM(CASE WHEN a.type = 'revenue' THEN (jb.credit - jb.debit) ELSE 0.00 END), 0.00)::numeric(18,2) AS gross_rev
    FROM months m
    LEFT JOIN jurnal_umum ju
      ON ju.owner_id = p_owner_id
     AND EXTRACT(YEAR FROM ju.tx_date) = p_tax_year
     AND EXTRACT(MONTH FROM ju.tx_date) = m.m_no
    LEFT JOIN jurnal_baris jb ON jb.journal_id = ju.id
    LEFT JOIN accounts a ON a.id = jb.account_id
    GROUP BY m.m_no, m.m_start
  ),
  cum AS (
    SELECT
      mr.m_no,
      mr.m_start,
      mr.gross_rev,
      SUM(mr.gross_rev) OVER (ORDER BY mr.m_no)::numeric(18,2) AS cum_rev
    FROM monthly_rev mr
  )
  SELECT
    c.m_no AS month_no,
    c.m_start AS month_start,
    c.gross_rev AS gross_revenue,
    c.cum_rev AS cumulative_gross_revenue,
    v_tax_type AS taxpayer_type,
    CASE
      WHEN v_tax_type = 'umkm_pp55_final' THEN
        GREATEST(0.00, LEAST(c.gross_rev, c.cum_rev - 500000000.00))::numeric(18,2)
      ELSE c.gross_rev
    END AS taxable_revenue,
    CASE
      WHEN v_tax_type = 'umkm_pp55_final' THEN 0.0050::numeric(6,4)
      ELSE 0.0000::numeric(6,4)
    END AS tax_rate,
    CASE
      WHEN v_tax_type = 'umkm_pp55_final' THEN
        ROUND(GREATEST(0.00, LEAST(c.gross_rev, c.cum_rev - 500000000.00)) * 0.0050, 2)::numeric(18,2)
      ELSE 0.00::numeric(18,2)
    END AS estimated_pph_final
  FROM cum c
  ORDER BY c.m_no ASC;
END;
$$;

-- 4. Grants to meseid_owner_ctx
GRANT EXECUTE ON FUNCTION
  fn_financial_ratios(uuid, date, date),
  fn_monthly_revenue_breakdown(uuid, date, date),
  fn_spt_annual_summary(uuid, integer)
TO meseid_owner_ctx;
