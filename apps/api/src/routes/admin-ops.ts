import { Elysia, t } from "elysia";
import { requireAdmin } from "../middleware/auth";
import {
  listAdminAlertsController,
  createAdminAlertController,
  updateAdminAlertStatusController,
  listAdminSystemLogsController,
  purgeOldLogsController,
  listAdminChannelsHealthController,
  resetStaleChannelController,
} from "../modules/admin/ops";

export const adminOpsRoutes = new Elysia()
  .use(requireAdmin)
  .get("/ops/alerts", listAdminAlertsController as any, {
    query: t.Object({
      status: t.Optional(t.String()),
      severity: t.Optional(t.String()),
      limit: t.Optional(t.String()),
    }),
  })
  .post("/ops/alerts", createAdminAlertController as any, {
    body: t.Object({
      severity: t.Union([
        t.Literal("low"),
        t.Literal("medium"),
        t.Literal("high"),
        t.Literal("critical"),
      ]),
      title: t.String({ minLength: 2, maxLength: 180 }),
      description: t.String({ minLength: 2, maxLength: 1000 }),
    }),
  })
  .patch("/ops/alerts/:id", updateAdminAlertStatusController as any, {
    params: t.Object({ id: t.String() }),
    body: t.Object({
      status: t.Union([
        t.Literal("open"),
        t.Literal("acknowledged"),
        t.Literal("resolved"),
      ]),
      reason: t.Optional(t.String()),
    }),
  })
  .get("/ops/logs", listAdminSystemLogsController as any, {
    query: t.Object({
      level: t.Optional(t.String()),
      component: t.Optional(t.String()),
      search: t.Optional(t.String()),
      limit: t.Optional(t.String()),
    }),
  })
  .post("/ops/logs/purge", purgeOldLogsController as any, {
    body: t.Optional(
      t.Object({
        retentionDays: t.Optional(t.Number()),
      })
    ),
  })
  .get("/ops/channels-health", listAdminChannelsHealthController as any)
  .post("/ops/channels/:ownerId/reset-stale", resetStaleChannelController as any, {
    params: t.Object({ ownerId: t.String() }),
    body: t.Object({
      channelType: t.Union([
        t.Literal("whatsapp"),
        t.Literal("telegram"),
        t.Literal("google"),
      ]),
      connectionId: t.Optional(t.String()),
    }),
  });
