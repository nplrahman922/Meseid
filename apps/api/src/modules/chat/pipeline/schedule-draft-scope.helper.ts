import type { Tx } from "../../../db/client";

export interface ScheduleDraftScope {
  channel?: "whatsapp" | "telegram" | "web";
  chatId?: string;
  senderId?: string;
  senderName?: string;
  isGroup: boolean;
  isVerifiedOwnerSender?: boolean;
}

export interface PendingScheduleActionRow {
  id: string;
  type: string;
  payload: any;
  expires_at: Date;
}

export interface ScheduleOriginMetadata {
  origin_channel: "whatsapp" | "telegram" | "web" | null;
  origin_chat_id: string | null;
  origin_chat_type: "group" | "private" | null;
  created_by_sender_id: string | null;
  created_by_name: string | null;
}

export function buildScheduleOriginMetadata(scope?: ScheduleDraftScope): ScheduleOriginMetadata {
  if (!scope) {
    return {
      origin_channel: null,
      origin_chat_id: null,
      origin_chat_type: null,
      created_by_sender_id: null,
      created_by_name: null,
    };
  }
  return {
    origin_channel: scope.channel ?? null,
    origin_chat_id: scope.chatId?.trim() || null,
    origin_chat_type: scope.isGroup ? "group" : "private",
    created_by_sender_id: scope.senderId?.trim() || null,
    created_by_name: scope.senderName?.trim() || null,
  };
}

export function extractScheduleOriginFromPayload(payload: any): ScheduleOriginMetadata {
  const parsed = typeof payload === "string" ? JSON.parse(payload) : payload || {};
  return {
    origin_channel: parsed.origin_channel ?? null,
    origin_chat_id: parsed.origin_chat_id ?? null,
    origin_chat_type: parsed.origin_chat_type ?? null,
    created_by_sender_id: parsed.created_by_sender_id ?? parsed.origin_sender_id ?? null,
    created_by_name: parsed.created_by_name ?? null,
  };
}

/**
 * Mengambil draf `pending_actions` aktif terisolasi per ruang & pengirim:
 * - Di Grup: wajib cocok `origin_chat_id` DAN `origin_sender_id` agar anggota B tidak mengonfirmasi draf anggota A.
 * - Di DM: hanya mengambil draf non-grup (`origin_chat_type <> 'group'`).
 */
export async function findScopedPendingScheduleAction(
  tx: Tx,
  ownerId: string,
  scope?: ScheduleDraftScope
): Promise<PendingScheduleActionRow | null> {
  if (scope?.isGroup) {
    if (!scope.chatId || !scope.senderId) return null;
    const rows = await tx<PendingScheduleActionRow[]>`
      SELECT id, type, payload, expires_at
      FROM pending_actions
      WHERE owner_id = ${ownerId}::uuid
        AND status = 'pending'
        AND type IN ('create_schedule', 'delete_schedule')
        AND expires_at > now()
        AND jsonb_typeof(payload) = 'object'
        AND payload->>'origin_chat_type' = 'group'
        AND payload->>'origin_chat_id' = ${scope.chatId}
        AND payload->>'origin_sender_id' = ${scope.senderId}
      ORDER BY created_at DESC
      LIMIT 1;
    `;
    return rows[0] ?? null;
  }

  const rows = await tx<PendingScheduleActionRow[]>`
    SELECT id, type, payload, expires_at
    FROM pending_actions
    WHERE owner_id = ${ownerId}::uuid
      AND status = 'pending'
      AND type IN ('create_schedule', 'delete_schedule')
      AND expires_at > now()
      AND (
        jsonb_typeof(payload) <> 'object'
        OR COALESCE(payload->>'origin_chat_type', 'private') <> 'group'
      )
    ORDER BY created_at DESC
    LIMIT 1;
  `;
  return rows[0] ?? null;
}

/**
 * Menggantikan draf pending sebelumnya khusus pada scope ruang & pengirim yang sama
 * agar draf milik anggota lain di grup tidak ikut kedaluwarsa.
 */
export async function replaceScopedPendingScheduleAction(
  tx: Tx,
  params: {
    ownerId: string;
    type: "create_schedule" | "delete_schedule";
    payload: Record<string, any>;
    scope?: ScheduleDraftScope;
  }
): Promise<void> {
  const { ownerId, type, payload, scope } = params;

  if (scope?.isGroup && scope.chatId && scope.senderId) {
    await tx`
      UPDATE pending_actions
      SET status = 'expired', updated_at = now()
      WHERE owner_id = ${ownerId}::uuid
        AND type = ${type}
        AND status = 'pending'
        AND jsonb_typeof(payload) = 'object'
        AND payload->>'origin_chat_type' = 'group'
        AND payload->>'origin_chat_id' = ${scope.chatId}
        AND payload->>'origin_sender_id' = ${scope.senderId};
    `;
  } else if (!scope?.isGroup) {
    await tx`
      UPDATE pending_actions
      SET status = 'expired', updated_at = now()
      WHERE owner_id = ${ownerId}::uuid
        AND type = ${type}
        AND status = 'pending'
        AND (
          jsonb_typeof(payload) <> 'object'
          OR COALESCE(payload->>'origin_chat_type', 'private') <> 'group'
        );
    `;
  }

  const originMeta = buildScheduleOriginMetadata(scope);
  const fullPayload = {
    ...payload,
    ...originMeta,
    origin_sender_id: originMeta.created_by_sender_id,
  };

  await tx`
    INSERT INTO pending_actions (owner_id, type, payload, status, expires_at)
    VALUES (
      ${ownerId}::uuid,
      ${type},
      ${fullPayload}::jsonb,
      'pending',
      now() + interval '15 minutes'
    );
  `;
}
