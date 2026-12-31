import { Elysia, t } from "elysia";
import {
  generateTelegramOtpController,
  checkChannelConflictController,
  handleWhatsAppLoggedOutController,
  listActiveChannelsController,
  syncWhatsAppGroupsInternalController,
  resolveGroupWelcomeController,
} from "../modules/bot";
import { internalIngestSystemLogController } from "../modules/admin/ops";

/**
 * Rute API Internal yang hanya dapat diakses antar-service (bot -> api)
 * Terproteksi dengan header x-internal-secret.
 */
export const internalRoutes = new Elysia({ prefix: "/internal" })
  .get("/channels/active", listActiveChannelsController, {
    query: t.Optional(
      t.Object({
        channel: t.Optional(t.Union([t.Literal("whatsapp"), t.Literal("telegram")])),
      })
    ),
  })
  .post("/telegram/generate-otp", generateTelegramOtpController, {
    body: t.Object({
      bot_id: t.String(),
      chat_id: t.String(),
    }),
  })
  .post("/channel/check-conflict", checkChannelConflictController, {
    body: t.Object({
      channel: t.Union([t.Literal("whatsapp"), t.Literal("telegram")]),
      external_account_id: t.String(),
      session_id: t.Optional(t.String()),
      owner_id: t.Optional(t.String()),
    }),
  })
  .post("/whatsapp/on-logged-out", handleWhatsAppLoggedOutController, {
    body: t.Object({
      session_id: t.String(),
      owner_id: t.Optional(t.String()),
    }),
  })
  .post("/whatsapp/sync-groups", syncWhatsAppGroupsInternalController, {
    body: t.Object({
      session_id: t.String(),
      owner_id: t.Optional(t.String()),
      phone_number: t.Optional(t.String()),
      groups: t.Array(
        t.Object({
          id: t.String(),
          subject: t.Optional(t.String()),
        })
      ),
    }),
  })
  .post("/group-welcome/resolve", resolveGroupWelcomeController, {
    body: t.Object({
      channel: t.Union([t.Literal("whatsapp"), t.Literal("telegram")]),
      session_id: t.Optional(t.String()),
      bot_id: t.Optional(t.String()),
      owner_id: t.Optional(t.String()),
      phone_number: t.Optional(t.String()),
      group_id: t.String({ minLength: 1 }),
      group_name: t.Optional(t.String()),
      new_members: t.Array(
        t.Object({
          id: t.String(),
          name: t.Optional(t.Nullable(t.String())),
          username: t.Optional(t.Nullable(t.String())),
          mentionToken: t.Optional(t.Nullable(t.String())),
        })
      ),
    }),
  })
  .post("/system-logs", internalIngestSystemLogController as any, {
    body: t.Object({
      level: t.Union([t.Literal("info"), t.Literal("warn"), t.Literal("error")]),
      component: t.String({ minLength: 1, maxLength: 64 }),
      code: t.Optional(t.String({ maxLength: 64 })),
      message: t.String({ minLength: 1, maxLength: 600 }),
      metadata: t.Optional(t.Record(t.String(), t.Any())),
    }),
  });
