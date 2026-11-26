import type { Tx } from "../../../../db/client";
import type { BerandaWeeklyDay } from "../beranda.types";
import type { BerandaDateWindow } from "./beranda-date-window.helper";

export interface BerandaFinanceMetricsResult {
  transactionsCount: number;
  transactionsVerified: number;
  cashBalance: number;
  monthNetCashFlow: number;
  weeklyIncome: number;
  weeklyExpense: number;
  weeklySurplus: number;
  weeklyDays: BerandaWeeklyDay[];
}

/**
 * Mengambil agregat transaksi bulan ini, posisi saldo kas/bank, serta arus kas 7 hari (Sen–Min).
 */
export async function aggregateBerandaFinance(
  tx: Tx,
  ownerId: string,
  win: BerandaDateWindow
): Promise<BerandaFinanceMetricsResult> {
  const [txRows, cashRows, weekRows] = await Promise.all([
    tx<{ total_count: number; verified_count: number }[]>`
      SELECT
        COUNT(*)::int AS total_count,
        COUNT(*) FILTER (
          WHERE EXISTS (
            SELECT 1 FROM transaction_evidences te
            WHERE te.journal_id = j.id
              AND te.verification_status IN ('verified_by_owner', 'matched')
          )
        )::int AS verified_count
      FROM jurnal_umum j
      WHERE j.owner_id = ${ownerId}::uuid
        AND j.kind = 'normal'
        AND j.tx_date >= ${win.monthStart}::date
        AND j.tx_date <= ${win.todayDate}::date;
    `,
    tx<{ cash_balance: number; month_net_cash: number }[]>`
      SELECT
        COALESCE(SUM(jb.debit - jb.credit) FILTER (WHERE j.tx_date <= ${win.todayDate}::date), 0)::float8 AS cash_balance,
        COALESCE(SUM(jb.debit - jb.credit) FILTER (
          WHERE j.tx_date >= ${win.monthStart}::date AND j.tx_date <= ${win.todayDate}::date
        ), 0)::float8 AS month_net_cash
      FROM accounts a
      LEFT JOIN jurnal_baris jb ON jb.account_id = a.id AND jb.owner_id = ${ownerId}::uuid
      LEFT JOIN jurnal_umum j ON j.id = jb.journal_id AND j.owner_id = ${ownerId}::uuid
      WHERE a.owner_id = ${ownerId}::uuid
        AND a.is_cash = true
        AND a.active = true;
    `,
    tx<{ tx_day: string; income: number; expense: number }[]>`
      SELECT
        to_char(j.tx_date, 'YYYY-MM-DD') AS tx_day,
        COALESCE(SUM(jb.debit), 0)::float8 AS income,
        COALESCE(SUM(jb.credit), 0)::float8 AS expense
      FROM jurnal_baris jb
      JOIN jurnal_umum j ON j.id = jb.journal_id AND j.owner_id = ${ownerId}::uuid
      JOIN accounts a ON a.id = jb.account_id AND a.owner_id = ${ownerId}::uuid
      WHERE jb.owner_id = ${ownerId}::uuid
        AND a.is_cash = true
        AND j.kind = 'normal'
        AND j.tx_date >= ${win.weekStart}::date
        AND j.tx_date <= ${win.weekEnd}::date
      GROUP BY j.tx_date;
    `,
  ]);

  const byDay = new Map<string, { income: number; expense: number }>();
  for (const r of weekRows) {
    byDay.set(r.tx_day, {
      income: Math.round(Number(r.income || 0)),
      expense: Math.round(Number(r.expense || 0)),
    });
  }

  let weeklyIncome = 0;
  let weeklyExpense = 0;
  const weeklyDays: BerandaWeeklyDay[] = win.weekDays.map((d) => {
    const found = byDay.get(d.date) || { income: 0, expense: 0 };
    weeklyIncome += found.income;
    weeklyExpense += found.expense;
    return {
      date: d.date,
      dayCode: d.dayCode,
      income: found.income,
      expense: found.expense,
    };
  });

  return {
    transactionsCount: Number(txRows[0]?.total_count ?? 0),
    transactionsVerified: Number(txRows[0]?.verified_count ?? 0),
    cashBalance: Math.round(Number(cashRows[0]?.cash_balance ?? 0)),
    monthNetCashFlow: Math.round(Number(cashRows[0]?.month_net_cash ?? 0)),
    weeklyIncome,
    weeklyExpense,
    weeklySurplus: weeklyIncome - weeklyExpense,
    weeklyDays,
  };
}
