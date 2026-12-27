import { Elysia, t } from "elysia";
import {
  approveFollowupLeadController,
  convertFollowupLeadController,
  dismissFollowupLeadController,
  getFollowupOverviewController,
  scanFollowupLeadsController,
  updateFollowupConfigController,
} from "./controllers/followup.controllers";

export const followupRoutes = new Elysia({ prefix: "/followup" })
  .get("/overview", getFollowupOverviewController, {
    query: t.Object({
      status: t.Optional(t.String()),
      search: t.Optional(t.String()),
    }),
  })
  .put("/config", updateFollowupConfigController, {
    body: t.Object({
      enabled: t.Optional(t.Boolean()),
      inactivity_hours: t.Optional(t.Number()),
      min_potential_score: t.Optional(t.Number()),
      daily_send_limit: t.Optional(t.Number()),
      notify_channel: t.Optional(
        t.Union([
          t.Literal("auto"),
          t.Literal("whatsapp"),
          t.Literal("telegram"),
          t.Literal("dashboard_only"),
        ])
      ),
      custom_notify_recipient: t.Optional(t.Union([t.String(), t.Null()])),
      respect_operating_hours: t.Optional(t.Boolean()),
      use_kb_context: t.Optional(t.Boolean()),
      custom_lead_criteria: t.Optional(t.Union([t.String(), t.Null()])),
    }),
  })
  .post("/scan", scanFollowupLeadsController)
  .post("/leads/:id/approve", approveFollowupLeadController, {
    params: t.Object({ id: t.String() }),
    body: t.Object({
      interval: t.Union([
        t.Literal("3_days"),
        t.Literal("1_week"),
        t.Literal("1_month"),
        t.Literal("now"),
      ]),
      draftMessage: t.Optional(t.Union([t.String(), t.Null()])),
    }),
  })
  .post("/leads/:id/dismiss", dismissFollowupLeadController, {
    params: t.Object({ id: t.String() }),
    body: t.Optional(
      t.Object({
        reason: t.Optional(t.String()),
      })
    ),
  })
  .post("/leads/:id/convert", convertFollowupLeadController, {
    params: t.Object({ id: t.String() }),
  });
