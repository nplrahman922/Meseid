import { withSystemContext } from "../../../db/client";
import { errorResponse, successResponse } from "../../../logs";
import { reconcilePendingOrderAction } from "../actions/reconcile-pending-order.action";

export async function reconcileOrderController({
  owner,
  body,
  set,
}: {
  owner: { id: string };
  body?: { orderId?: string };
  set: { status?: number | string };
}) {
  try {
    const data = await withSystemContext((tx) =>
      reconcilePendingOrderAction(tx, owner.id, body?.orderId)
    );
    return successResponse({ data }, "Status transaksi Midtrans diperiksa");
  } catch (err: any) {
    return errorResponse(set, "RECONCILE_FAILED", err?.message || "Gagal memeriksa status pembayaran", 400);
  }
}
