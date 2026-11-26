import type { Tx } from "../../../db/client";
import { successResponse } from "../../../logs";
import { getTaxSummaryAction } from "../actions/get-tax-summary.action";
import { handleFinanceControllerError } from "../helpers/finance-error.helper";

export async function getTaxSummaryController({
  owner,
  query,
  runOwnerTx,
  set,
}: {
  owner: { id: string };
  query?: { taxYear?: string };
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  try {
    const taxYear = query?.taxYear ? Number(query.taxYear) : undefined;
    if (taxYear !== undefined && (!Number.isInteger(taxYear) || taxYear < 2020 || taxYear > 2100)) {
      throw new Error("Parameter taxYear tidak valid.");
    }
    const data = await runOwnerTx((tx) => getTaxSummaryAction(tx, owner.id, taxYear));
    return successResponse({ data }, "Ringkasan SPT Tahunan UMKM berhasil diambil");
  } catch (err: any) {
    return handleFinanceControllerError(set, err, "GET_TAX_SUMMARY_FAILED");
  }
}
