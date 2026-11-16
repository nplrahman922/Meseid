import type { Context } from "elysia";
import { env } from "../../../config/env";
import { withSystemContext } from "../../../db/client";
import { listActiveChannelsAction } from "../actions/list-active-channels.action";

/**
 * Controller untuk GET /api/internal/channels/active
 * Digunakan oleh apps/bot saat startup untuk memulihkan seluruh bot produksi dari PostgreSQL.
 */
export async function listActiveChannelsController(
  ctx: Context<{
    query: { channel?: "whatsapp" | "telegram" };
    headers: { "x-internal-secret"?: string };
  }>
) {
  const secretHeader = ctx.headers["x-internal-secret"];
  if (!secretHeader || secretHeader !== env.INTERNAL_API_SECRET) {
    ctx.set.status = 401;
    return {
      status: "error",
      error: "Unauthorized internal service",
    };
  }

  const channelFilter =
    ctx.query?.channel === "whatsapp" || ctx.query?.channel === "telegram"
      ? ctx.query.channel
      : undefined;

  const data = await withSystemContext(async (tx) => {
    return await listActiveChannelsAction(tx, channelFilter);
  });

  return {
    status: "success",
    data,
  };
}
