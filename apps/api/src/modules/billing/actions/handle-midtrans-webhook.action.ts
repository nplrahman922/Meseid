import type { Tx } from "../../../db/client";
import { createModuleLogger } from "../../../logs";
import { MidtransAdapter } from "../adapters/midtrans.adapter";
import { BillingError } from "../billing.types";
import { publishAdminRealtimeEvent, publishOwnerRealtimeEvent } from "../../realtime";

const webhookLogger = createModuleLogger("billing-midtrans-webhook");

export interface MidtransWebhookPayload {
  order_id: string;
  status_code: string;
  gross_amount: string;
  signature_key: string;
  transaction_status: string;
  fraud_status?: string;
  transaction_id?: string;
  payment_type?: string;
}

function mapMidtransStatus(
  txStatus: string,
  fraudStatus?: string
): "pending" | "settlement" | "capture" | "deny" | "expire" | "cancel" {
  const s = (txStatus || "").toLowerCase();
  const f = (fraudStatus || "").toLowerCase();
  if (s === "capture") {
    return f === "challenge" ? "pending" : "capture";
  }
  if (s === "settlement") return "settlement";
  if (s === "deny") return "deny";
  if (s === "expire") return "expire";
  if (s === "cancel" || s === "refund" || s === "partial_refund") return "cancel";
  return "pending";
}

/**
 * Memproses webhook Midtrans secara aman:
 * 1. Verifikasi SHA-512 signature (`timingSafeEqual`).
 * 2. Monotone state guard: status final (`settlement`/`capture`) tidak boleh ditimpa rollback.
 * 3. Eksekusi `fn_activate_subscription(p_order_id)` secara atomik.
 */
export async function handleMidtransWebhookAction(
  tx: Tx,
  payload: MidtransWebhookPayload,
  options?: { serverKey?: string }
) {
  const isValidSig = MidtransAdapter.verifySignature({
    orderId: payload.order_id,
    statusCode: payload.status_code,
    grossAmount: payload.gross_amount,
    signatureKey: payload.signature_key,
    serverKey: options?.serverKey,
  });

  if (!isValidSig) {
    throw new BillingError(401, "INVALID_MIDTRANS_SIGNATURE", "Signature webhook Midtrans tidak valid.");
  }

  const [existing] = await tx<any[]>`
    SELECT id, owner_id, order_id, status, gross_amount, metadata
    FROM payment_history
    WHERE order_id = ${payload.order_id}
    FOR UPDATE;
  `;

  if (!existing) {
    throw new BillingError(404, "ORDER_NOT_FOUND", `Order '${payload.order_id}' tidak ditemukan.`);
  }

  const nextStatus = mapMidtransStatus(payload.transaction_status, payload.fraud_status);
  const incomingAmount = Number(payload.gross_amount);
  if (!Number.isFinite(incomingAmount) || incomingAmount !== Number(existing.gross_amount)) {
    throw new BillingError(
      400,
      "AMOUNT_MISMATCH",
      `Nominal gross_amount webhook (${payload.gross_amount}) tidak cocok dengan Quote Lock (${existing.gross_amount}).`
    );
  }

  // Monotone state guard: order yang sudah settled/captured tidak boleh turun kembali ke pending/expire/cancel
  const alreadyFinalPaid = existing.status === "settlement" || existing.status === "capture";
  if (alreadyFinalPaid && nextStatus !== "settlement" && nextStatus !== "capture") {
    webhookLogger.warn("Mengabaikan notifikasi webhook non-paid setelah order sudah lunas", {
      orderId: payload.order_id,
      existingStatus: existing.status,
      incomingStatus: payload.transaction_status,
    });
    return {
      orderId: payload.order_id,
      status: existing.status,
      activation: { status: "ignored_monotone_guard" },
    };
  }

  await tx`
    UPDATE payment_history
    SET status = ${nextStatus},
        signature_verified = true,
        raw_event_id = COALESCE(${payload.transaction_id || null}, raw_event_id),
        metadata = metadata || ${tx.json({
          last_webhook_status: payload.transaction_status,
          payment_type: payload.payment_type || null,
          webhook_received_at: new Date().toISOString(),
        })},
        updated_at = now()
    WHERE id = ${existing.id}::uuid;
  `;

  let activation: any = { status: nextStatus };
  if (nextStatus === "settlement" || nextStatus === "capture") {
    const [actRow] = await tx<{ fn_activate_subscription: any }[]>`
      SELECT fn_activate_subscription(${payload.order_id});
    `;
    activation = actRow?.fn_activate_subscription || { status: "activated" };
  }

  publishOwnerRealtimeEvent(
    existing.owner_id,
    ["langganan", "beranda", "persona", "auth"],
    `midtrans_webhook_${nextStatus}`
  );
  publishAdminRealtimeEvent(
    ["admin-overview", "admin-billing", "admin-owners"],
    `midtrans_webhook_${nextStatus}`
  );

  return {
    orderId: payload.order_id,
    status: nextStatus,
    activation,
  };
}
