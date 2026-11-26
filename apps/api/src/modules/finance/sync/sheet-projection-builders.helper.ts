import type { Tx } from "../../../db/client";
import type { RowFormulaBuilder } from "./sheet-row-writer";
import { buildSheet03MatrixTabs } from "./sheet-matrix-builders.helper";

function isSemicolonFormulaLocale(locale?: string): boolean {
  const l = (locale || "in_ID").toLowerCase();
  return l.startsWith("in") || l.startsWith("id") || l.startsWith("de") || l.startsWith("fr") || l.startsWith("es");
}

export const bukuKasFormulaBuilder: RowFormulaBuilder = (rowNum, col) => {
  const inCol = col["cash_in"];
  const outCol = col["cash_out"];
  const balCol = col["running_balance"];
  if (!inCol || !outCol || !balCol) return [];
  const formula =
    rowNum <= 6
      ? `=${inCol}6-${outCol}6`
      : `=${balCol}${rowNum - 1}+${inCol}${rowNum}-${outCol}${rowNum}`;
  return [{ colKey: "running_balance", formula }];
};

export const subledgerRemainingFormula: RowFormulaBuilder = (rowNum, col) => {
  const amt = col["amount"];
  const paid = col["settled_amount"];
  if (!amt || !paid) return [];
  return [{ colKey: "remaining_amount", formula: `=${amt}${rowNum}-${paid}${rowNum}` }];
};

export const evidenceVarianceFormula: RowFormulaBuilder = (rowNum, col) => {
  const jAmt = col["journal_amount"];
  const rAmt = col["receipt_amount"];
  if (!jAmt || !rAmt) return [];
  return [{ colKey: "diff_amount", formula: `=${jAmt}${rowNum}-${rAmt}${rowNum}` }];
};

export const assetScheduleFormulaBuilder: RowFormulaBuilder = (rowNum, col, locale) => {
  const cost = col["acquisition_cost"];
  const res = col["residual_value"];
  const life = col["useful_life_months"];
  const dep = col["monthly_depreciation"];
  const elapsed = col["elapsed_months"];
  const acc = col["accumulated_depreciation"];
  if (!cost || !res || !life) return [];
  const sep = isSemicolonFormulaLocale(locale) ? ";" : ",";
  const out: Array<{ colKey: string; formula: string }> = [
    {
      colKey: "monthly_depreciation",
      formula: `=ROUND((${cost}${rowNum}-${res}${rowNum})/${life}${rowNum}${sep}0)`,
    },
  ];
  if (dep && acc && elapsed) {
    out.push({
      colKey: "accumulated_depreciation",
      formula: `=ROUND(MIN(${elapsed}${rowNum}${sep}${life}${rowNum})*${dep}${rowNum}${sep}0)`,
    });
  }
  if (dep && acc) {
    out.push({ colKey: "book_value", formula: `=${cost}${rowNum}-${acc}${rowNum}` });
  }
  return out;
};

const MONTH_LABELS_ID = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

/**
 * Menyusun matriks baris data untuk tab Template 03 (`Neraca_Saldo`, `Buku_Besar`, `Bulanan_Komparatif`,
 * `Analisis_DER`) dan Template 04 (`Helper_SPT_Tahunan`) langsung dari fungsi SQL PostgreSQL (`008`, `039`, `040`).
 */
export async function buildReportsAndTaxRows(
  tx: Tx,
  ownerId: string,
  fiscalYear: number,
  locale?: string
) {
  const fromDate = `${fiscalYear}-01-01`;
  const toDate = `${fiscalYear}-12-31`;
  const sep = isSemicolonFormulaLocale(locale) ? ";" : ",";

  const trialRows = await tx<any[]>`
    SELECT account_code, account_name, account_type,
           opening_balance::float8 AS opening_balance,
           period_debit::float8 AS period_debit,
           period_credit::float8 AS period_credit,
           ending_balance::float8 AS ending_balance
    FROM fn_trial_balance(${ownerId}::uuid, ${fromDate}::date, ${toDate}::date);
  `;

  const ledgerRows = await tx<any[]>`
    SELECT to_char(bb.tx_date, 'YYYY-MM-DD') AS tx_date,
           COALESCE(ju.journal_number, '') AS journal_number,
           bb.account_code, bb.account_name,
           bb.journal_description, bb.debit::float8 AS debit, bb.credit::float8 AS credit,
           bb.running_balance::float8 AS running_balance
    FROM buku_besar bb
    JOIN jurnal_umum ju ON ju.id = bb.journal_id
    WHERE bb.owner_id = ${ownerId}::uuid
      AND EXTRACT(YEAR FROM bb.tx_date) = ${fiscalYear}
    ORDER BY bb.tx_date ASC, bb.created_at ASC, bb.debit DESC
    LIMIT 450;
  `;

  const bsRows = await tx<any[]>`
    SELECT account_code, account_name, account_type, amount::float8 AS amount
    FROM fn_balance_sheet(${ownerId}::uuid, ${toDate}::date);
  `;

  const [ratios] = await tx<any[]>`
    SELECT total_liabilities::float8 AS total_liabilities,
           total_equity::float8 AS total_equity,
           debt_to_equity_ratio::float8 AS der,
           der_health_status
    FROM fn_financial_ratios(${ownerId}::uuid, ${fromDate}::date, ${toDate}::date);
  `;

  const sptRows = await tx<any[]>`
    SELECT s.month_no,
           s.gross_revenue::float8 AS gross_revenue,
           s.cumulative_gross_revenue::float8 AS cumulative_gross_revenue,
           s.taxable_revenue::float8 AS taxable_revenue,
           (s.tax_rate * 100)::float8 AS tax_rate_pct,
           s.estimated_pph_final::float8 AS estimated_pph_final,
           COALESCE(p.payment_status, CASE WHEN s.cumulative_gross_revenue <= 500000000 THEN 'exempt_under_500m' ELSE 'unpaid' END) AS payment_status,
           COALESCE(p.ntpn_code, '') AS ntpn_code
    FROM fn_spt_annual_summary(${ownerId}::uuid, ${fiscalYear}::integer) s
    LEFT JOIN finance_tax_payments p
      ON p.owner_id = ${ownerId}::uuid
     AND p.tax_year = ${fiscalYear}::integer
     AND p.month_no = s.month_no
    ORDER BY s.month_no ASC;
  `;

  const matrixTabs = await buildSheet03MatrixTabs(tx, ownerId, fiscalYear);

  return {
    bukuBesar: ledgerRows.map((r) => [
      r.tx_date, r.journal_number, r.account_code, r.account_name, r.journal_description, r.debit, r.credit, r.running_balance,
    ]),
    neracaSaldo: trialRows.map((r) => [
      r.account_code, r.account_name, r.account_type, r.opening_balance, r.period_debit, r.period_credit, r.ending_balance,
    ]),
    matriksMingguan: matrixTabs.matriksMingguan,
    pendapatanBulanan: matrixTabs.pendapatanBulanan,
    bulananKomparatif: bsRows.map((r, i) => {
      const row = 6 + i;
      return [
        r.account_code,
        r.account_name,
        r.amount,
        0,
        `=C${row}-D${row}`,
        `=IF(D${row}=0${sep}0${sep}(C${row}-D${row})/D${row})`,
      ];
    }),
    tahunan12Bulan: matrixTabs.tahunan12Bulan,
    analisisDer: ratios
      ? [[`Tahun ${fiscalYear}`, ratios.total_liabilities, ratios.der ?? 0, ratios.total_equity, ratios.der_health_status]]
      : [],
    helperSpt: sptRows.map((s) => [
      s.month_no,
      MONTH_LABELS_ID[s.month_no - 1] || `Bulan ${s.month_no}`,
      s.gross_revenue,
      s.cumulative_gross_revenue,
      s.taxable_revenue,
      s.tax_rate_pct,
      s.estimated_pph_final,
      s.payment_status,
      s.ntpn_code,
    ]),
  };
}
