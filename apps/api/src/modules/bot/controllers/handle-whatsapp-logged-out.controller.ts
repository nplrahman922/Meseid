import type { Context } from "elysia";
import { verifyInternalSecret } from "../../../lib/security-sanitize";
import { adminSql } from "../../../db/client";
import { handleWhatsAppLoggedOutAction } from "../actions/handle-whatsapp-logged-out.action";
import { publishAdminRealtimeEvent, publishOwnerRealtimeEvent } from "../../realtime";

/**
 * Controller untuk POST /api/internal/whatsapp/on-logged-out
 * Menerima notifikasi internal saat sesi WhatsApp logout via HP (kode 401).
 */
export async function handleWhatsAppLoggedOutController(
  ctx: Context<{
    body: {
      session_id: string;
      owner_id?: string;
    };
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

  const { session_id, owner_id } = ctx.body || {};
  if (!session_id) {
    ctx.set.status = 400;
    return {
      status: "error",
      error: "session_id wajib disertakan.",
    };
  }

  const result = await adminSql.begin(async (tx) => {
    return await handleWhatsAppLoggedOutAction(tx, session_id, owner_id);
  });

  const resolvedOwnerId = owner_id || (result as any)?.ownerId || (result as any)?.owner_id;
  publishOwnerRealtimeEvent(resolvedOwnerId, ["kanal", "beranda"], "whatsapp_logged_out");
  publishAdminRealtimeEvent(["admin-ops", "admin-owners", "admin-overview"], "whatsapp_logged_out");

  return {
    status: "ok",
    data: result,
  };
}
