import { Elysia, t } from "elysia";
import { requireOwner } from "../../middleware/auth";
import { createMidtransCheckoutController } from "./controllers/create-midtrans-checkout.controller";
import { getBillingSummaryController } from "./controllers/get-billing-summary.controller";
import { handleMidtransWebhookController } from "./controllers/handle-midtrans-webhook.controller";
import { listCreditLedgerController } from "./controllers/list-credit-ledger.controller";
import { listPackagesLiveIdrController } from "./controllers/list-packages-live-idr.controller";
import { listPaymentHistoryController } from "./controllers/list-payment-history.controller";
import { reconcileOrderController } from "./controllers/reconcile-order.controller";

const ownerBillingRoutes = new Elysia()
  .use(requireOwner)
  .get("/summary", getBillingSummaryController)
  .get("/packages", listPackagesLiveIdrController)
  .get("/history", listPaymentHistoryController, {
    query: t.Object({ limit: t.Optional(t.String()) }),
  })
  .get("/ledger", listCreditLedgerController, {
    query: t.Object({ limit: t.Optional(t.String()) }),
  })
  .post("/checkout", createMidtransCheckoutController, {
    body: t.Object({
      productType: t.Union([t.Literal("subscription"), t.Literal("topup")]),
      billingPeriod: t.Optional(t.Union([t.Literal("monthly"), t.Literal("yearly")])),
      packageCode: t.Optional(t.String()),
    }),
  })
  .post("/reconcile", reconcileOrderController, {
    body: t.Optional(t.Object({ orderId: t.Optional(t.String()) })),
  });

export const billingRoutes = new Elysia()
  .post("/webhook/midtrans", handleMidtransWebhookController, {
    body: t.Object({
      order_id: t.String(),
      status_code: t.String(),
      gross_amount: t.String(),
      signature_key: t.String(),
      transaction_status: t.String(),
      fraud_status: t.Optional(t.String()),
      transaction_id: t.Optional(t.String()),
      payment_type: t.Optional(t.String()),
    }),
  })
  .group("", (app) => app.use(ownerBillingRoutes));
