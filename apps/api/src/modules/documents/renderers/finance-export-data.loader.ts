import type { Tx } from "../../../db/client";

export interface FinanceExportSnapshot {
  businessName: string;
  businessAddress: string | null;
  city: string | null;
  npwp: string | null;
  taxpayerType: string;
  periodStart: string;
  periodEnd: string;
  prevPeriodStart: string;
  prevPeriodEnd: string;
  incomeCurrent: Array<{ account_code: string; account_name: string; account_type: string; amount: number }>;
  incomePrevious: Array<{ account_code: string; account_name: string; account_type: string; amount: number }>;
  balanceCurrent: Array<{ account_code: string; account_name: string; account_type: string; amount: number }>;
  balancePrevious: Array<{ account_code: string; account_name: string; account_type: string; amount: number }>;
  trialBalance: Array<{
    account_code: string;
    account_name: string;
    account_type: string;
    normal_balance: string;
    opening_balance: number;
    period_debit: number;
    period_credit: number;
    ending_balance: number;
  }>;
  ratios: Record<string, any> | null;
  openingCashBalance: number;
  cashBookRows: Array<{
    tx_date: string;
    journal_number: string | null;
    cash_account_code: string;
    cash_account_name: string;
    description: string;
    cash_in: number;
    cash_out: number;
    cash_balance: number;
  }>;
  journalLines: Array<{
    journal_number: string;
    tx_date: string;
    account_code: string;
    account_name: string;
    description: string;
    memo: string | null;
    debit: number;
    credit: number;
    channel: string;
    source: string;
    kind: string;
  }>;
  subledgers: Array<{
    journal_number: string;
    tx_date: string;
    party_name: string;
    party_type: string;
    due_date: string | null;
    amount: number;
    settled_amount: number;
    outstanding_amount: number;
    status: string;
    aging_bucket: string;
  }>;
  assets: Array<Record<string, any>>;
  evidences: Array<Record<string, any>>;
  sptSummary: Array<Record<string, any>>;
}

function shiftPeriodBack(startIso: string, endIso: string): { prevStart: string; prevEnd: string } {
  const s = new Date(`${startIso}T00:00:00Z`);
  const e = new Date(`${endIso}T00:00:00Z`);

  // Bila rentang mencakup tepat satu bulan kalender penuh (tgl 1 s.d. akhir bulan),
  // geser ke bulan kalender sebelumnya secara penuh (mis. 1–30 Nov -> 1–31 Okt).
  const isFirstDay = s.getUTCDate() === 1;
  const monthEndDay = new Date(Date.UTC(e.getUTCFullYear(), e.getUTCMonth() + 1, 0)).getUTCDate();
  const isSameYearMonth = s.getUTCFullYear() === e.getUTCFullYear() && s.getUTCMonth() === e.getUTCMonth();
  if (isFirstDay && isSameYearMonth && e.getUTCDate() === monthEndDay) {
    const pStart = new Date(Date.UTC(s.getUTCFullYear(), s.getUTCMonth() - 1, 1));
    const pEnd = new Date(Date.UTC(s.getUTCFullYear(), s.getUTCMonth(), 0));
    return {
      prevStart: pStart.toISOString().slice(0, 10),
      prevEnd: pEnd.toISOString().slice(0, 10),
    };
  }

  const diffDays = Math.max(1, Math.round((e.getTime() - s.getTime()) / 86400000) + 1);
  const pEnd = new Date(s.getTime() - 86400000);
  const pStart = new Date(pEnd.getTime() - (diffDays - 1) * 86400000);
  return {
    prevStart: pStart.toISOString().slice(0, 10),
    prevEnd: pEnd.toISOString().slice(0, 10),
  };
}

/**
 * Mengambil seluruh snapshot data akuntansi `periodStart..periodEnd` dari PostgreSQL (`withOwnerContext`)
 * untuk dipakai secara konsisten oleh renderer `.pdf` maupun `.xlsx`.
 */
export async function loadFinanceExportSnapshot(
  tx: Tx,
  ownerId: string,
  periodStart: string,
  periodEnd: string
): Promise<FinanceExportSnapshot> {
  const { prevStart, prevEnd } = shiftPeriodBack(periodStart, periodEnd);
  const taxYear = Number(periodEnd.slice(0, 4));

  const [ownerRow] = await tx<any[]>`
    SELECT business_name, business_address, city, npwp, taxpayer_type
    FROM owners
    WHERE id = ${ownerId}::uuid
    LIMIT 1;
  `;

  const incomeCurrent = await tx<any[]>`
    SELECT account_code, account_name, account_type, amount::float8 AS amount
    FROM fn_income_statement(${ownerId}::uuid, ${periodStart}::date, ${periodEnd}::date);
  `;
  const incomePrevious = await tx<any[]>`
    SELECT account_code, account_name, account_type, amount::float8 AS amount
    FROM fn_income_statement(${ownerId}::uuid, ${prevStart}::date, ${prevEnd}::date);
  `;
  const balanceCurrent = await tx<any[]>`
    SELECT account_code, account_name, account_type, amount::float8 AS amount
    FROM fn_balance_sheet(${ownerId}::uuid, ${periodEnd}::date);
  `;
  const balancePrevious = await tx<any[]>`
    SELECT account_code, account_name, account_type, amount::float8 AS amount
    FROM fn_balance_sheet(${ownerId}::uuid, ${prevEnd}::date);
  `;
  const trialBalance = await tx<any[]>`
    SELECT account_code, account_name, account_type, normal_balance,
           opening_balance::float8 AS opening_balance,
           period_debit::float8 AS period_debit,
           period_credit::float8 AS period_credit,
           ending_balance::float8 AS ending_balance
    FROM fn_trial_balance(${ownerId}::uuid, ${periodStart}::date, ${periodEnd}::date);
  `;
  const [ratios] = await tx<any[]>`
    SELECT total_assets::float8 AS total_assets, cash_and_bank::float8 AS cash_and_bank,
           total_liabilities::float8 AS total_liabilities, total_equity::float8 AS total_equity,
           period_revenue::float8 AS period_revenue, period_expense::float8 AS period_expense,
           period_net_profit::float8 AS period_net_profit,
           debt_to_equity_ratio::float8 AS debt_to_equity_ratio,
           debt_to_asset_ratio::float8 AS debt_to_asset_ratio,
           net_profit_margin_pct::float8 AS net_profit_margin_pct, der_health_status
    FROM fn_financial_ratios(${ownerId}::uuid, ${periodStart}::date, ${periodEnd}::date);
  `;

  const [openCash] = await tx<{ bal: number }[]>`
    SELECT COALESCE(SUM(jb.debit - jb.credit), 0)::float8 AS bal
    FROM jurnal_baris jb
    JOIN jurnal_umum ju ON ju.id = jb.journal_id
    JOIN accounts a ON a.id = jb.account_id
    WHERE jb.owner_id = ${ownerId}::uuid AND a.is_cash = true AND ju.tx_date < ${periodStart}::date;
  `;

  const cashBookRows = await tx<any[]>`
    SELECT to_char(bk.tx_date, 'YYYY-MM-DD') AS tx_date, ju.journal_number,
           bk.cash_account_code, bk.cash_account_name,
           bk.transaction_description AS description,
           bk.cash_in::float8 AS cash_in, bk.cash_out::float8 AS cash_out,
           bk.cash_balance::float8 AS cash_balance
    FROM buku_kas bk
    JOIN jurnal_umum ju ON ju.id = bk.journal_id
    WHERE bk.owner_id = ${ownerId}::uuid
      AND bk.tx_date BETWEEN ${periodStart}::date AND ${periodEnd}::date
    ORDER BY bk.tx_date ASC, bk.created_at ASC;
  `;

  const journalLines = await tx<any[]>`
    SELECT COALESCE(ju.journal_number, ju.id::text) AS journal_number,
           to_char(ju.tx_date, 'YYYY-MM-DD') AS tx_date,
           a.code AS account_code, a.name AS account_name,
           ju.description, jb.memo,
           jb.debit::float8 AS debit, jb.credit::float8 AS credit,
           ju.channel, ju.source, ju.kind
    FROM jurnal_baris jb
    JOIN jurnal_umum ju ON ju.id = jb.journal_id
    JOIN accounts a ON a.id = jb.account_id
    WHERE ju.owner_id = ${ownerId}::uuid
      AND ju.tx_date BETWEEN ${periodStart}::date AND ${periodEnd}::date
    ORDER BY ju.tx_date ASC, ju.created_at ASC, jb.debit DESC;
  `;

  const subledgers = await tx<any[]>`
    SELECT COALESCE(ju.journal_number, bp.id::text) AS journal_number,
           to_char(ju.tx_date, 'YYYY-MM-DD') AS tx_date,
           p.name AS party_name, p.type AS party_type,
           to_char(bp.due_date, 'YYYY-MM-DD') AS due_date,
           bp.amount::float8 AS amount, bp.settled_amount::float8 AS settled_amount,
           (bp.amount - bp.settled_amount)::float8 AS outstanding_amount, bp.status,
           CASE
             WHEN bp.due_date IS NULL OR bp.due_date >= ${periodEnd}::date THEN 'current'
             WHEN ${periodEnd}::date - bp.due_date BETWEEN 1 AND 30 THEN '1-30 days'
             WHEN ${periodEnd}::date - bp.due_date BETWEEN 31 AND 60 THEN '31-60 days'
             ELSE '60+ days'
           END AS aging_bucket
    FROM buku_pembantu bp
    JOIN parties p ON p.id = bp.party_id
    JOIN jurnal_baris jb ON jb.id = bp.journal_line_id
    JOIN jurnal_umum ju ON ju.id = jb.journal_id
    WHERE bp.owner_id = ${ownerId}::uuid
      AND ju.tx_date <= ${periodEnd}::date
    ORDER BY bp.due_date ASC NULLS LAST, ju.tx_date ASC;
  `;

  const assets = await tx<any[]>`
    SELECT asset_code, asset_name, category, account_code,
           to_char(acquisition_date, 'YYYY-MM-DD') AS acquisition_date,
           acquisition_cost::float8 AS acquisition_cost,
           residual_value::float8 AS residual_value,
           useful_life_months, depreciation_method,
           monthly_depreciation::float8 AS monthly_depreciation,
           elapsed_months,
           accumulated_depreciation::float8 AS accumulated_depreciation,
           book_value::float8 AS book_value, status
    FROM fn_fixed_assets_schedule(${ownerId}::uuid, ${periodEnd}::date);
  `;

  const evidences = await tx<any[]>`
    SELECT COALESCE(journal_number, journal_id::text) AS journal_number,
           to_char(receipt_date, 'YYYY-MM-DD') AS receipt_date,
           COALESCE(evidence_type, 'manual_note') AS evidence_type,
           merchant_name, receipt_no,
           journal_amount::float8 AS journal_amount,
           COALESCE(receipt_amount, 0)::float8 AS receipt_amount,
           amount_variance::float8 AS amount_variance,
           verification_status
    FROM manajemen_bukti_transaksi
    WHERE owner_id = ${ownerId}::uuid
      AND tx_date BETWEEN ${periodStart}::date AND ${periodEnd}::date
    ORDER BY tx_date ASC;
  `;

  const sptSummary = await tx<any[]>`
    SELECT s.month_no,
           s.gross_revenue::float8 AS gross_revenue,
           s.cumulative_gross_revenue::float8 AS cumulative_gross_revenue,
           s.taxable_revenue::float8 AS taxable_revenue,
           (s.tax_rate * 100)::float8 AS tax_rate_pct,
           s.estimated_pph_final::float8 AS estimated_pph_final,
           COALESCE(p.payment_status, CASE WHEN s.cumulative_gross_revenue <= 500000000 THEN 'exempt_under_500m' ELSE 'unpaid' END) AS payment_status,
           COALESCE(p.ntpn_code, '') AS ntpn_code
    FROM fn_spt_annual_summary(${ownerId}::uuid, ${taxYear}::integer) s
    LEFT JOIN finance_tax_payments p
      ON p.owner_id = ${ownerId}::uuid AND p.tax_year = ${taxYear} AND p.month_no = s.month_no
    ORDER BY s.month_no ASC;
  `;

  return {
    businessName: ownerRow?.business_name || "USAHA SAYA",
    businessAddress: ownerRow?.business_address ?? null,
    city: ownerRow?.city ?? null,
    npwp: ownerRow?.npwp ?? null,
    taxpayerType: ownerRow?.taxpayer_type || "umkm_pp55_final",
    periodStart,
    periodEnd,
    prevPeriodStart: prevStart,
    prevPeriodEnd: prevEnd,
    incomeCurrent,
    incomePrevious,
    balanceCurrent,
    balancePrevious,
    trialBalance,
    ratios: ratios ?? null,
    openingCashBalance: openCash?.bal ?? 0,
    cashBookRows,
    journalLines,
    subledgers,
    assets,
    evidences,
    sptSummary,
  };
}
