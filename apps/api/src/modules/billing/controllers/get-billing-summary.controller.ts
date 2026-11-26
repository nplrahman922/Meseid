import { withSystemContext } from "../../../db/client";
import { errorResponse, successResponse } from "../../../logs";
import { getBillingSummaryAction } from "../actions/get-billing-summary.action";

export async function getBillingSummaryController({
  owner,
  set,
}: {
  owner: { id: string };
  set: { status?: number | string };
}) {
  try {
    const data = await withSystemContext((tx) => getBillingSummaryAction(tx, owner.id));
    return successResponse({ data }, "Ringkasan langganan & kredit USD berhasil diambil");
  } catch (err: any) {
    return errorResponse(set, "BILLING_SUMMARY_FAILED", err?.message || "Gagal mengambil ringkasan billing", 500);
  }
}
