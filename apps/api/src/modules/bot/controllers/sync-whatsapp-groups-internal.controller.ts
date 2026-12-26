import type { Context } from "elysia";
import { verifyInternalSecret } from "../../../lib/security-sanitize";
import { withSystemContext } from "../../../db/client";
import { syncWhatsAppGroupsInternalAction } from "../actions/sync-whatsapp-groups-internal.action";
import { publishAdminRealtimeEvent, publishOwnerRealtimeEvent } from "../../realtime";

/**
 * Controller untuk POST /api/internal/whatsapp/sync-groups
 * Menerima daftar grup WhatsApp dari Bot Gateway (saat connect, groups.upsert, atau re-invite).
 */
export async function syncWhatsAppGroupsInternalController(
  ctx: Context<{
    body: {
      session_id: string;
      owner_id?: string;
      phone_number?: string;
      groups: Array<{ id: string; subject?: string }>;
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

  const { session_id, owner_id, phone_number, groups } = ctx.body || {};
  if (!session_id || !Array.isArray(groups)) {
    ctx.set.status = 400;
    return {
      status: "error",
      error: "session_id dan groups wajib disertakan.",
    };
  }

  const result = await withSystemContext((tx) =>
    syncWhatsAppGroupsInternalAction(tx, {
      session_id,
      owner_id,
      phone_number,
      groups,
    })
  );

  const resolvedOwnerId = owner_id || (result as any)?.ownerId || (result as any)?.owner_id;
  publishOwnerRealtimeEvent(resolvedOwnerId, ["kanal", "beranda"], "whatsapp_groups_synced");
  publishAdminRealtimeEvent(["admin-ops", "admin-owners"], "whatsapp_groups_synced");

  return {
    status: "ok",
    data: result,
  };
}
