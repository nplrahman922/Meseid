import type { Tx } from "../../../db/client";
import { errorResponse, successResponse } from "../../../logs";
import { listPaymentHistoryAction } from "../actions/list-payment-history.action";

export async function listPaymentHistoryController({
  owner,
  query,
  runOwnerTx,
  set,
}: {
  owner: { id: string };
  query: { limit?: string };
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  try {
    const limit = query?.limit ? Number(query.limit) : 30;
    const data = await runOwnerTx((tx) => listPaymentHistoryAction(tx, owner.id, limit));
    return successResponse({ data }, "Riwayat pembayaran berhasil diambil");
  } catch (err: any) {
    return errorResponse(set, "PAYMENT_HISTORY_FAILED", err?.message || "Gagal memuat riwayat pembayaran", 500);
  }
}
