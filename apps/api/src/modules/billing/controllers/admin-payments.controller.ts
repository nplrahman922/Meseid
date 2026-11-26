import { withSystemContext, type Tx } from "../../../db/client";
import { errorResponse, successResponse, type SetContext } from "../../../logs";
import {
  adminListPaymentsAction,
  type AdminListPaymentsQuery,
} from "../actions/admin-list-payments.action";
import { reconcilePendingOrderAction } from "../actions/reconcile-pending-order.action";

export async function adminListPaymentsController({
  runAdminTx,
  query,
  set,
}: {
  runAdminTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  query?: AdminListPaymentsQuery;
  set: SetContext;
}) {
  try {
    const data = await runAdminTx((tx) => adminListPaymentsAction(tx, query));
    return successResponse(data, "Daftar transaksi Midtrans berhasil dimuat");
  } catch (err: any) {
    return errorResponse(set, "LIST_PAYMENTS_FAILED", err?.message || "Gagal memuat transaksi Midtrans", 500);
  }
}

export async function adminReconcilePaymentController({
  runAdminTx,
  session,
  params,
  set,
}: {
  runAdminTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  session?: { userId?: string } | null;
  params: { orderId: string };
  set: SetContext;
}) {
  try {
    const orderId = (params?.orderId || "").trim();
    if (!orderId) {
      return errorResponse(set, "INVALID_ORDER_ID", "Order ID wajib diisi.", 400);
    }

    // 1. Cari metadata owner_id order via meseid_admin_ctx (read-only)
    const target = await runAdminTx(async (tx) => {
      const [row] = await tx<{ owner_id: string | null; status: string }[]>`
        SELECT owner_id, status FROM payment_history WHERE order_id = ${orderId} LIMIT 1;
      `;
      return row || null;
    });

    if (!target || !target.owner_id) {
      return errorResponse(set, "ORDER_NOT_FOUND", `Transaksi '${orderId}' tidak ditemukan.`, 404);
    }

    // 2. Jalankan rekonsiliasi aman via withSystemContext (tanpa melonggarkan RLS admin pada payment_history)
    const result = await withSystemContext((tx) =>
      reconcilePendingOrderAction(tx, target.owner_id!, orderId)
    );

    // 3. Catat audit trail Admin
    await runAdminTx(async (tx) => {
      await tx`
        INSERT INTO admin_audit_log (admin_id, target_owner_id, action, reason, metadata)
        VALUES (
          ${session?.userId || null}::uuid,
          ${target.owner_id}::uuid,
          'RECONCILE_PAYMENT',
          ${`Admin manual Midtrans reconcile for ${orderId}`},
          ${tx.json({ order_id: orderId, previous_status: target.status, result })}
        );
      `;
    });

    return successResponse(
      { result },
      result.reconciled
        ? `Status order ${orderId} berhasil disinkronkan (${result.status}).`
        : `Status order ${orderId} saat ini masih '${result.status}'.`
    );
  } catch (err: any) {
    return errorResponse(
      set,
      "RECONCILE_PAYMENT_FAILED",
      err?.message || "Gagal menyinkronkan status Midtrans",
      400
    );
  }
}
