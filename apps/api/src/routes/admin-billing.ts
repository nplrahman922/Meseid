import { Elysia, t } from "elysia";
import { requireAdmin } from "../middleware/auth";
import {
  adminGetFxAndPricingController,
  adminUpdatePlanPriceController,
  adminResetPlanPriceAutoController,
  adminUpdateTopupPackageController,
  adminResetTopupPackageAutoController,
  adminResetAllPricingAutoController,
  adminListPaymentsController,
  adminReconcilePaymentController,
} from "../modules/billing";

export const adminBillingRoutes = new Elysia()
  .use(requireAdmin)
  .get("/billing/fx-status", adminGetFxAndPricingController as any)
  .put("/billing/plan-prices/:id", adminUpdatePlanPriceController as any, {
    params: t.Object({ id: t.String() }),
    body: t.Object({
      basePriceUsd: t.Optional(t.Number()),
      monthlyCreditUsd: t.Optional(t.Number()),
      manualPriceIdr: t.Optional(t.Union([t.Number(), t.Null()])),
      reason: t.Optional(t.String()),
    }),
  })
  .post("/billing/plan-prices/:id/reset-auto", adminResetPlanPriceAutoController as any, {
    params: t.Object({ id: t.String() }),
  })
  .put("/billing/topup-packages/:id", adminUpdateTopupPackageController as any, {
    params: t.Object({ id: t.String() }),
    body: t.Object({
      displayName: t.Optional(t.String()),
      basePriceUsd: t.Optional(t.Number()),
      creditUsdAmount: t.Optional(t.Number()),
      manualPriceIdr: t.Optional(t.Union([t.Number(), t.Null()])),
      durationDays: t.Optional(t.Number()),
      isActive: t.Optional(t.Boolean()),
      reason: t.Optional(t.String()),
    }),
  })
  .post("/billing/topup-packages/:id/reset-auto", adminResetTopupPackageAutoController as any, {
    params: t.Object({ id: t.String() }),
  })
  .post("/billing/pricing/reset-all-auto", adminResetAllPricingAutoController as any)
  .get("/billing/payments", adminListPaymentsController as any, {
    query: t.Object({
      status: t.Optional(t.String()),
      productType: t.Optional(t.String()),
      search: t.Optional(t.String()),
      page: t.Optional(t.String()),
      limit: t.Optional(t.String()),
    }),
  })
  .post("/billing/payments/:orderId/reconcile", adminReconcilePaymentController as any, {
    params: t.Object({ orderId: t.String() }),
  });
