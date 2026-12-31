import type { Context } from "elysia";
import { verifyInternalSecret } from "../../../lib/security-sanitize";
import { withSystemContext } from "../../../db/client";
import { publishOwnerRealtimeEvent } from "../../realtime";
import {
  resolveGroupWelcomeAction,
  type ResolveGroupWelcomeInput,
} from "../actions/resolve-group-welcome.action";

/**
 * Controller untuk POST /api/internal/group-welcome/resolve
 * Dipanggil oleh Bot Gateway (WA / Telegram) saat anggota baru masuk ke grup.
 */
export async function resolveGroupWelcomeController(
  ctx: Context<{
    body: ResolveGroupWelcomeInput;
    headers: { "x-internal-secret"?: string };
  }>
) {
  const secretHeader = ctx.headers["x-internal-secret"];
  if (!verifyInternalSecret(secretHeader)) {
    ctx.set.status = 401;
    return {
      status: "error",
      error: "Unauthorized internal service",
    };
  }

  const body = ctx.body;
  if (!body?.channel || !body?.group_id || !Array.isArray(body.new_members)) {
    ctx.set.status = 400;
    return {
      status: "error",
      error: "channel, group_id, dan new_members wajib disertakan.",
    };
  }

  const result = await withSystemContext((tx) => resolveGroupWelcomeAction(tx, body));

  if (result.owner_id && result.should_send) {
    publishOwnerRealtimeEvent(result.owner_id, ["beranda", "kanal"], "group_welcome_sent");
  } else if (result.owner_id && result.reason === "group_discovered_welcome_disabled") {
    publishOwnerRealtimeEvent(result.owner_id, ["kanal"], "group_discovered");
  }

  return {
    status: "ok",
    data: result,
  };
}
