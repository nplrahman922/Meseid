import type { Tx } from "../../../db/client";
import { successResponse } from "../../../logs";
import { getFinanceReportsAction } from "../actions/get-finance-reports.action";
import { handleFinanceControllerError } from "../helpers/finance-error.helper";

export async function getFinanceReportsController({
  owner,
  query,
  runOwnerTx,
  set,
}: {
  owner: { id: string };
  query?: { from?: string; to?: string; type?: "all" | "income_statement" | "balance_sheet" | "trial_balance" | "ratios" | "revenue_breakdown" };
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  try {
    const data = await runOwnerTx((tx) =>
      getFinanceReportsAction(tx, owner.id, {
        from: query?.from,
        to: query?.to,
        type: query?.type,
      })
    );
    return successResponse({ data }, "Laporan keuangan berhasil diambil");
  } catch (err: any) {
    return handleFinanceControllerError(set, err, "GET_REPORTS_FAILED");
  }
}
