import type { Tx } from "../../../../db/client";
import { getWhatsappGroups } from "../../../bot/bot.gateway.client";
import { upsertDiscoveredWhatsAppGroupsAction } from "./upsert-discovered-whatsapp-groups.action";

export interface SyncOwnerWhatsAppGroupsResult {
  connected: boolean;
  session_id: string;
  synced_count: number;
  inserted_count: number;
  updated_count: number;
  error?: string;
}

/**
 * Menarik daftar seluruh grup WhatsApp aktif milik owner dari Bot Gateway
 * dan menyinkronkannya ke tabel channel_access_rules agar siap diaktifkan.
 */
export async function syncOwnerWhatsAppGroupsAction(
  tx: Tx,
  ownerId: string,
  fetchGroupsFn: typeof getWhatsappGroups = getWhatsappGroups
): Promise<SyncOwnerWhatsAppGroupsResult> {
  const defaultSessionId = `owner_${ownerId.replace(/-/g, "_")}`;

  const [conn] = await tx<{ session_ref: string | null; status: string }[]>`
    SELECT session_ref, status
    FROM channel_connections
    WHERE owner_id = ${ownerId}::uuid
      AND channel = 'whatsapp'
    ORDER BY (status = 'connected') DESC, updated_at DESC
    LIMIT 1;
  `;

  const sessionId =
    conn?.session_ref && conn.session_ref !== "default" ? conn.session_ref : defaultSessionId;

  const gatewayResult = await fetchGroupsFn(sessionId);
  if (!gatewayResult.connected) {
    return {
      connected: false,
      session_id: sessionId,
      synced_count: 0,
      inserted_count: 0,
      updated_count: 0,
      error: gatewayResult.error || "Sesi WhatsApp belum terhubung.",
    };
  }

  const upsertRes = await upsertDiscoveredWhatsAppGroupsAction(tx, ownerId, gatewayResult.groups);
  return {
    connected: true,
    session_id: sessionId,
    ...upsertRes,
  };
}
