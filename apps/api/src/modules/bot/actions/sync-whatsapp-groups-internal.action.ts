import type { Tx } from "../../../db/client";
import { createModuleLogger } from "../../../logs/logger";
import {
  upsertDiscoveredWhatsAppGroupsAction,
  type DiscoveredWhatsAppGroupInput,
} from "../../owner/kanal/actions/upsert-discovered-whatsapp-groups.action";

const logger = createModuleLogger("sync-whatsapp-groups-internal");

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface SyncWhatsAppGroupsInternalInput {
  session_id: string;
  owner_id?: string;
  phone_number?: string;
  groups: DiscoveredWhatsAppGroupInput[];
}

export interface SyncWhatsAppGroupsInternalResult {
  resolved_owner_id: string | null;
  synced_count: number;
  inserted_count: number;
  updated_count: number;
}

/**
 * Menyelesaikan owner_id tenant secara fail-closed dari session_id/channel_connections,
 * lalu mencatat seluruh grup WhatsApp hasil auto-discovery ke channel_access_rules.
 */
export async function syncWhatsAppGroupsInternalAction(
  tx: Tx,
  input: SyncWhatsAppGroupsInternalInput
): Promise<SyncWhatsAppGroupsInternalResult> {
  const sessionId = (input.session_id || "").trim();
  if (!sessionId || sessionId === "default") {
    return { resolved_owner_id: null, synced_count: 0, inserted_count: 0, updated_count: 0 };
  }

  let candidateOwnerId =
    input.owner_id && UUID_REGEX.test(input.owner_id.trim()) ? input.owner_id.trim() : null;

  if (!candidateOwnerId && sessionId.startsWith("owner_")) {
    const derived = sessionId.replace(/^owner_/, "").replace(/_/g, "-");
    if (UUID_REGEX.test(derived)) {
      candidateOwnerId = derived;
    }
  }

  const cleanPhone = (input.phone_number || "").replace(/[^0-9]/g, "");

  let resolvedOwnerId: string | null = null;
  if (candidateOwnerId) {
    const [ownerRow] = await tx<{ id: string }[]>`
      SELECT id FROM owners WHERE id = ${candidateOwnerId}::uuid AND status = 'active' LIMIT 1;
    `;
    resolvedOwnerId = ownerRow?.id || null;
  }

  if (!resolvedOwnerId) {
    const [conn] = await tx<{ owner_id: string }[]>`
      SELECT cc.owner_id
      FROM channel_connections cc
      JOIN owners o ON o.id = cc.owner_id
      WHERE cc.channel = 'whatsapp'
        AND o.status = 'active'
        AND (
          cc.session_ref = ${sessionId}
          OR (${cleanPhone !== ""} AND regexp_replace(cc.external_account_id, '[^0-9]', '', 'g') = ${cleanPhone})
        )
      ORDER BY (cc.status = 'connected') DESC, cc.updated_at DESC
      LIMIT 1;
    `;
    resolvedOwnerId = conn?.owner_id || null;
  }

  if (!resolvedOwnerId) {
    logger.warn(
      `Sinkronisasi grup WhatsApp diabaikan: tenant untuk sesi '${sessionId}' tidak ditemukan (fail-closed).`,
      { sessionId }
    );
    return { resolved_owner_id: null, synced_count: 0, inserted_count: 0, updated_count: 0 };
  }

  const result = await upsertDiscoveredWhatsAppGroupsAction(tx, resolvedOwnerId, input.groups || []);
  logger.info(
    `Sinkronisasi grup WhatsApp internal selesai untuk owner ${resolvedOwnerId}: ${result.synced_count} grup (${result.inserted_count} baru).`,
    { ownerId: resolvedOwnerId, sessionId, ...result }
  );

  return {
    resolved_owner_id: resolvedOwnerId,
    ...result,
  };
}
