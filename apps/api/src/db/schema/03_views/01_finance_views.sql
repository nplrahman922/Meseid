-- =============================================================================
-- 03_views/01_finance_views.sql
-- Security-invoker financial reporting views (RLS enforced via caller context).
-- =============================================================================

-- 1. Buku Besar (General Ledger Running Balance)
CREATE OR REPLACE VIEW buku_besar WITH (security_invoker = true) AS
SELECT
  jb.id AS line_id,
  ju.id AS journal_id,
  ju.owner_id,
  ju.tx_date,
  ju.description AS journal_description,
  ju.source,
  ju.kind,
  a.id AS account_id,
  a.code AS account_code,
  a.name AS account_name,
  a.type AS account_type,
  a.normal_balance,
  jb.debit,
  jb.credit,
  jb.memo,
  SUM(
    CASE
      WHEN a.normal_balance = 'debit' THEN (jb.debit - jb.credit)
      ELSE (jb.credit - jb.debit)
    END
  ) OVER (
    PARTITION BY jb.owner_id, jb.account_id
    ORDER BY ju.tx_date, ju.created_at, jb.id
    ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
  ) AS running_balance,
  ju.created_at
FROM jurnal_baris jb
JOIN jurnal_umum ju ON ju.id = jb.journal_id
JOIN accounts a ON a.id = jb.account_id;

-- 2. Neraca Saldo (Trial Balance)
CREATE OR REPLACE VIEW neraca_saldo WITH (security_invoker = true) AS
SELECT
  a.owner_id,
  a.id AS account_id,
  a.code AS account_code,
  a.name AS account_name,
  a.type AS account_type,
  a.normal_balance,
  COALESCE(SUM(jb.debit), 0.00) AS total_debit,
  COALESCE(SUM(jb.credit), 0.00) AS total_credit,
  CASE
    WHEN a.normal_balance = 'debit' THEN COALESCE(SUM(jb.debit - jb.credit), 0.00)
    ELSE COALESCE(SUM(jb.credit - jb.debit), 0.00)
  END AS ending_balance
FROM accounts a
LEFT JOIN jurnal_baris jb ON jb.account_id = a.id
GROUP BY a.owner_id, a.id, a.code, a.name, a.type, a.normal_balance;

-- 3. Buku Kas (Cash Book)
CREATE OR REPLACE VIEW buku_kas WITH (security_invoker = true) AS
SELECT
  jb.id AS line_id,
  ju.id AS journal_id,
  ju.owner_id,
  ju.tx_date,
  ju.description AS transaction_description,
  a.code AS cash_account_code,
  a.name AS cash_account_name,
  jb.debit AS cash_in,
  jb.credit AS cash_out,
  jb.memo,
  SUM(jb.debit - jb.credit) OVER (
    PARTITION BY jb.owner_id, jb.account_id
    ORDER BY ju.tx_date, ju.created_at, jb.id
    ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
  ) AS cash_balance,
  ju.created_at
FROM jurnal_baris jb
JOIN jurnal_umum ju ON ju.id = jb.journal_id
JOIN accounts a ON a.id = jb.account_id
WHERE a.is_cash = true;

-- 4. Subledger Aging (Aging Utang / Piutang)
CREATE OR REPLACE VIEW subledger_aging WITH (security_invoker = true) AS
SELECT
  bp.id AS subledger_id,
  bp.owner_id,
  p.id AS party_id,
  p.name AS party_name,
  p.type AS party_type,
  bp.due_date,
  bp.amount,
  bp.settled_amount,
  (bp.amount - bp.settled_amount) AS outstanding_amount,
  bp.status,
  CASE
    WHEN bp.due_date IS NULL OR bp.due_date >= CURRENT_DATE THEN 'current'
    WHEN CURRENT_DATE - bp.due_date BETWEEN 1 AND 30 THEN '1-30 days'
    WHEN CURRENT_DATE - bp.due_date BETWEEN 31 AND 60 THEN '31-60 days'
    ELSE '60+ days'
  END AS aging_bucket
FROM buku_pembantu bp
JOIN parties p ON p.id = bp.party_id
WHERE bp.status IN ('unpaid', 'partially_paid', 'overdue');

-- 5. Buku Aset Tetap (Fixed Assets View)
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

-- 6. Manajemen Bukti Transaksi (Transaction Evidence Audit View)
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
