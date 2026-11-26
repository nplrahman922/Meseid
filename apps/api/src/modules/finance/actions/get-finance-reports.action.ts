import type { Tx } from "../../../db/client";

export interface GetFinanceReportsInput {
  from?: string;
  to?: string;
  type?: "all" | "income_statement" | "balance_sheet" | "trial_balance" | "ratios" | "revenue_breakdown";
}

/**
 * Mengambil Laporan Keuangan SAK EMKM read-only dari fungsi SQL PostgreSQL (`008`, `039`, `040`).
 */
export async function getFinanceReportsAction(
  tx: Tx,
  ownerId: string,
  input: GetFinanceReportsInput = {}
) {
  const today = new Date().toISOString().slice(0, 10);
  const toDate = input.to?.trim() || today;
  const fromDate = input.from?.trim() || `${toDate.slice(0, 7)}-01`;
  const reportType = input.type || "all";

  const result: Record<string, any> = { period: { from: fromDate, to: toDate } };

  if (reportType === "all" || reportType === "income_statement") {
    const rows = await tx<any[]>`
      SELECT account_code, account_name, account_type, amount::float8 AS amount
      FROM fn_income_statement(${ownerId}::uuid, ${fromDate}::date, ${toDate}::date);
    `;
    const totalRevenue = Number(
      rows.filter((r) => r.account_type === "revenue").reduce((s, r) => s + Number(r.amount), 0).toFixed(2)
    );
    const totalExpense = Number(
      rows.filter((r) => r.account_type === "expense").reduce((s, r) => s + Number(r.amount), 0).toFixed(2)
    );
    result.incomeStatement = {
      items: rows,
      totalRevenue,
      totalExpense,
      netProfit: Number((totalRevenue - totalExpense).toFixed(2)),
    };
  }

  if (reportType === "all" || reportType === "balance_sheet") {
    const rows = await tx<any[]>`
      SELECT account_code, account_name, account_type, amount::float8 AS amount
      FROM fn_balance_sheet(${ownerId}::uuid, ${toDate}::date);
    `;
    const totalAssets = Number(
      rows.filter((r) => r.account_type === "asset").reduce((s, r) => s + Number(r.amount), 0).toFixed(2)
    );
    const totalLiabilities = Number(
      rows.filter((r) => r.account_type === "liability").reduce((s, r) => s + Number(r.amount), 0).toFixed(2)
    );
    const totalEquity = Number(
      rows.filter((r) => r.account_type === "equity").reduce((s, r) => s + Number(r.amount), 0).toFixed(2)
    );
    const liabilitiesAndEquity = Number((totalLiabilities + totalEquity).toFixed(2));
    result.balanceSheet = {
      asOf: toDate,
      items: rows,
      totalAssets,
      totalLiabilities,
      totalEquity,
      liabilitiesAndEquity,
      isBalanced: Math.abs(totalAssets - liabilitiesAndEquity) < 0.01,
    };
  }

  if (reportType === "all" || reportType === "trial_balance") {
    result.trialBalance = await tx<any[]>`
      SELECT account_code, account_name, account_type, normal_balance,
             opening_balance::float8 AS opening_balance,
             period_debit::float8 AS period_debit,
             period_credit::float8 AS period_credit,
             ending_balance::float8 AS ending_balance
      FROM fn_trial_balance(${ownerId}::uuid, ${fromDate}::date, ${toDate}::date);
    `;
  }

  if (reportType === "all" || reportType === "ratios") {
    const [ratioRow] = await tx<any[]>`
      SELECT total_assets::float8 AS total_assets,
             cash_and_bank::float8 AS cash_and_bank,
             total_liabilities::float8 AS total_liabilities,
             total_equity::float8 AS total_equity,
             period_revenue::float8 AS period_revenue,
             period_expense::float8 AS period_expense,
             period_net_profit::float8 AS period_net_profit,
             debt_to_equity_ratio::float8 AS debt_to_equity_ratio,
             debt_to_asset_ratio::float8 AS debt_to_asset_ratio,
             net_profit_margin_pct::float8 AS net_profit_margin_pct,
             der_health_status
      FROM fn_financial_ratios(${ownerId}::uuid, ${fromDate}::date, ${toDate}::date);
    `;
    result.ratios = ratioRow ?? null;
  }

  if (reportType === "revenue_breakdown") {
    result.revenueBreakdown = await tx<any[]>`
      SELECT to_char(tx_date, 'YYYY-MM-DD') AS tx_date, journal_number, account_code,
             account_name, channel, description, revenue_amount::float8 AS revenue_amount
      FROM fn_monthly_revenue_breakdown(${ownerId}::uuid, ${fromDate}::date, ${toDate}::date);
    `;
  }

  return result;
}
