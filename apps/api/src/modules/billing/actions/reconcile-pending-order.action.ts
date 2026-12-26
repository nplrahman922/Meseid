import type { Tx } from "../../../db/client";
import { MidtransAdapter } from "../adapters/midtrans.adapter";
import { publishAdminRealtimeEvent, publishOwnerRealtimeEvent } from "../../realtime";

/**
 * Menarik status aktual transaksi pending dari Midtrans Status API (`/v2/{orderId}/status`)
 * agar UI Owner ter-update seketika saat kembali dari tab pembayaran tanpa harus menunggu webhook.
 */
export async function reconcilePendingOrderAction(
  tx: Tx,
  ownerId: string,
  orderId?: string,
  deps?: {
    getStatusFn?: typeof MidtransAdapter.getTransactionStatus;
    serverKey?: string;
    isProduction?: boolean;
  }
) {
  const [target] = orderId
    ? await tx<any[]>`
        SELECT id, order_id, gross_amount, status, metadata
        FROM payment_history
        WHERE owner_id = ${ownerId}::uuid AND order_id = ${orderId}
        FOR UPDATE;
      `
    : await tx<any[]>`
        SELECT id, order_id, gross_amount, status, metadata
        FROM payment_history
        WHERE owner_id = ${ownerId}::uuid AND status = 'pending'
        ORDER BY created_at DESC
        LIMIT 1
        FOR UPDATE;
      `;

  if (!target) {
    return { reconciled: false, status: "no_pending_order" };
  }

  if (target.status === "settlement" || target.status === "capture") {
    return { reconciled: true, orderId: target.order_id, status: target.status, alreadyFinal: true };
  }

  if (target.status !== "pending") {
    return { reconciled: false, orderId: target.order_id, status: target.status };
  }

  const getStatusFn = deps?.getStatusFn || MidtransAdapter.getTransactionStatus;
  const remote = await getStatusFn(target.order_id, {
    serverKey: deps?.serverKey,
    isProduction: deps?.isProduction,
  });

  if (!remote) {
    return { reconciled: false, orderId: target.order_id, status: "pending" };
  }

  const txStatus = String(remote.transaction_status || "").toLowerCase();
  const fraud = String(remote.fraud_status || "").toLowerCase();
  const mappedStatus =
    txStatus === "capture"
      ? (fraud === "challenge" ? "pending" : "capture")
      : txStatus === "settlement"
      ? "settlement"
      : txStatus === "deny"
      ? "deny"
      : txStatus === "expire"
      ? "expire"
      : txStatus === "cancel"
      ? "cancel"
      : "pending";

  const incomingGross = Number(remote.gross_amount);
  if (!Number.isFinite(incomingGross) || incomingGross !== Number(target.gross_amount)) {
    return { reconciled: false, orderId: target.order_id, status: "amount_mismatch" };
  }

  if (mappedStatus === "pending") {
    return { reconciled: false, orderId: target.order_id, status: "pending" };
  }

  await tx`
    UPDATE payment_history
    SET status = ${mappedStatus},
        signature_verified = true,
        raw_event_id = COALESCE(${remote.transaction_id || null}, raw_event_id),
        metadata = metadata || ${tx.json({
          payment_type: remote.payment_type || null,
          reconciled_at: new Date().toISOString(),
        })},
        updated_at = now()
    WHERE id = ${target.id}::uuid;
  `;

  let activation: any = { status: mappedStatus };
  if (mappedStatus === "settlement" || mappedStatus === "capture") {
    const [act] = await tx<{ fn_activate_subscription: any }[]>`
      SELECT fn_activate_subscription(${target.order_id});
    `;
    activation = act?.fn_activate_subscription || { status: "activated" };
  }

  publishOwnerRealtimeEvent(
    ownerId,
    ["langganan", "beranda", "persona", "auth"],
    `midtrans_reconcile_${mappedStatus}`
  );
  publishAdminRealtimeEvent(
    ["admin-overview", "admin-billing", "admin-owners"],
    `midtrans_reconcile_${mappedStatus}`
  );

  return {
    reconciled: true,
    orderId: target.order_id,
    status: mappedStatus,
    activation,
  };
}
