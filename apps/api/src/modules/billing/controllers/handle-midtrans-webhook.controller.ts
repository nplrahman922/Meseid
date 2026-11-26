import { withSystemContext } from "../../../db/client";
import { errorResponse, successResponse } from "../../../logs";
import {
  handleMidtransWebhookAction,
  type MidtransWebhookPayload,
} from "../actions/handle-midtrans-webhook.action";
import { BillingError } from "../billing.types";

export async function handleMidtransWebhookController({
  body,
  set,
}: {
  body: MidtransWebhookPayload;
  set: { status?: number | string };
}) {
  try {
    const data = await withSystemContext((tx) => handleMidtransWebhookAction(tx, body));
    return successResponse({ data }, "Webhook Midtrans diproses");
  } catch (err: any) {
    if (err instanceof BillingError) {
      return errorResponse(set, err.code, err.message, err.statusCode);
    }
    return errorResponse(set, "WEBHOOK_ERROR", err?.message || "Gagal memproses notifikasi Midtrans", 400);
  }
}
