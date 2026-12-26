import { Elysia, t } from "elysia";
import { requireAdmin } from "../middleware/auth";
import {
  getAdminOverviewController,
  listAdminOwnersController,
  getAdminOwnerDetailController,
  getAdminTokenAnalyticsController,
  getAdminProviderCreditsController,
  syncAiModelsController,
  getAiModelsController,
  toggleAiModelController,
  listModerationLexiconsController,
  upsertModerationLexiconController,
  toggleModerationLexiconController,
  deleteModerationLexiconController,
} from "../modules/admin";
import {
  adminGrantCreditController,
  adminListFreePoliciesController,
  adminSetProModeController,
  adminUpsertFreePolicyController,
} from "../modules/billing";
import { adminAiPlatformRoutes } from "./admin-ai-platform";
import { adminBillingRoutes } from "./admin-billing";
import { adminOpsRoutes } from "./admin-ops";
import { adminGovernanceRoutes } from "./admin-governance";
import { adminEventsSseController, adminMutationRealtimePlugin } from "../modules/realtime";

export const adminRoutes = new Elysia()
  .use(requireAdmin)
  .use(adminMutationRealtimePlugin)
  .get("/events", adminEventsSseController)
  .use(adminAiPlatformRoutes)
  .use(adminBillingRoutes)
  .use(adminOpsRoutes)
  .use(adminGovernanceRoutes)
  .get("/overview", getAdminOverviewController, {
    query: t.Object({
      period: t.Optional(
        t.Union([
          t.Literal("today"),
          t.Literal("7d"),
          t.Literal("30d"),
          t.Literal("month"),
        ])
      ),
    }),
  })
  .get("/owners", listAdminOwnersController, {
    query: t.Object({
      search: t.Optional(t.String()),
      status: t.Optional(t.Union([t.Literal("all"), t.Literal("active"), t.Literal("suspended")])),
      plan: t.Optional(
        t.Union([
          t.Literal("all"),
          t.Literal("free"),
          t.Literal("pro_saldo"),
          t.Literal("pro_unlimited"),
        ])
      ),
      sort: t.Optional(
        t.Union([t.Literal("newest"), t.Literal("usage_30d"), t.Literal("credit_desc")])
      ),
      page: t.Optional(t.String()),
      limit: t.Optional(t.String()),
    }),
  })
  .get("/owners/:ownerId", getAdminOwnerDetailController, {
    params: t.Object({
      ownerId: t.String(),
    }),
  })
  .get("/telemetry/tokens", getAdminTokenAnalyticsController, {
    query: t.Object({
      period: t.Optional(
        t.Union([
          t.Literal("today"),
          t.Literal("7d"),
          t.Literal("30d"),
          t.Literal("month"),
          t.Literal("custom"),
        ])
      ),
      days: t.Optional(t.String()),
      from: t.Optional(t.String()),
      to: t.Optional(t.String()),
      feature: t.Optional(t.String()),
      billingMode: t.Optional(
        t.Union([
          t.Literal("all"),
          t.Literal("pro_wallet"),
          t.Literal("pro_unlimited"),
          t.Literal("free"),
        ])
      ),
    }),
  })
  .get("/telemetry/provider-credits", getAdminProviderCreditsController as any)
  .get("/ai/models", getAiModelsController)
  .post("/ai/sync", syncAiModelsController)
  .patch("/ai/models/toggle", toggleAiModelController)
  .get("/moderation/lexicons", listModerationLexiconsController)
  .post("/moderation/lexicons", upsertModerationLexiconController)
  .patch("/moderation/lexicons/:id/toggle", toggleModerationLexiconController)
  .delete("/moderation/lexicons/:id", deleteModerationLexiconController)
  .post("/billing/grant-credit", adminGrantCreditController, {
    body: t.Object({
      ownerId: t.String(),
      amountUsd: t.Number(),
      expiresDays: t.Optional(t.Number()),
      reason: t.Optional(t.String()),
    }),
  })
  .get("/billing/free-policies", adminListFreePoliciesController)
  .put("/billing/free-policies", adminUpsertFreePolicyController, {
    body: t.Object({
      policyCode: t.String(),
      displayName: t.String(),
      promoLabel: t.Optional(t.Union([t.String(), t.Null()])),
      scopeType: t.Optional(t.Union([t.Literal("global"), t.Literal("owner")])),
      ownerId: t.Optional(t.Union([t.String(), t.Null()])),
      dailyCreditUsd: t.Optional(t.Number()),
      weeklyCreditUsd: t.Optional(t.Number()),
      exhaustedBehavior: t.Optional(t.Union([t.Literal("pause_ai"), t.Literal("deterministic_only")])),
      isUnlimited: t.Optional(t.Boolean()),
      promoStartsAt: t.Optional(t.Union([t.String(), t.Null()])),
      promoEndsAt: t.Optional(t.Union([t.String(), t.Null()])),
      isActive: t.Optional(t.Boolean()),
      priority: t.Optional(t.Number()),
      notes: t.Optional(t.Union([t.String(), t.Null()])),
    }),
  })
  .put("/billing/pro-mode", adminSetProModeController, {
    body: t.Object({
      ownerId: t.String(),
      isUnlimited: t.Boolean(),
      reason: t.Optional(t.String()),
    }),
  });
