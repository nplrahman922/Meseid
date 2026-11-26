import { appSql, type Tx } from "../../../db/client";
import {
  buildScheduleOriginMetadata,
  type PendingScheduleActionRow,
  type ScheduleDraftScope,
} from "./schedule-draft-scope.helper";

const CUSTOMER_BOOKING_DRAFT_TYPE = "create_customer_booking";

/**
 * Menormalkan payload draft dari PostgreSQL (mendukung objek JSONB langsung maupun string JSON warisan).
 */
export function parseCustomerBookingDraftPayload(rawPayload: any): Record<string, any> {
  if (!rawPayload) return {};
  if (typeof rawPayload === "string") {
    try {
      const parsed = JSON.parse(rawPayload);
      return typeof parsed === "string" ? JSON.parse(parsed) : parsed || {};
    } catch {
      return {};
    }
  }
  return rawPayload;
}

function matchesBookingDraftScope(
  rawPayload: any,
  scope: { channel: string; chatType: "group" | "private"; chatId: string; senderId: string }
): boolean {
  const parsed = parseCustomerBookingDraftPayload(rawPayload);
  const pChannel = String(parsed.origin_channel || "whatsapp");
  const pChatType = String(parsed.origin_chat_type || "private");
  const pChatId = String(parsed.origin_chat_id || "");
  const pSenderId = String(parsed.origin_sender_id || parsed.created_by_sender_id || "");
  if (pChannel !== scope.channel || pChatType !== scope.chatType || pSenderId !== scope.senderId) {
    return false;
  }
  return scope.chatType === "private" || pChatId === scope.chatId;
}

/**
 * Mengambil draf `create_customer_booking` yang masih aktif (`pending` dan belum kedaluwarsa)
 * terisolasi ketat berdasarkan `owner_id`, `channel`, tipe ruang (`group`/`private`),
 * `chat_id`, dan `sender_id` pelanggan agar tidak pernah tertukar antar pelanggan.
 */
export async function findScopedCustomerBookingDraft(
  tx: Tx,
  ownerId: string,
  scope: ScheduleDraftScope
): Promise<PendingScheduleActionRow | null> {
  const channel = scope.channel || "whatsapp";
  const chatId = scope.chatId?.trim() || scope.senderId?.trim() || "";
  const senderId = scope.senderId?.trim() || "";
  if (!senderId) return null;

  const chatType = scope.isGroup ? "group" : "private";
  const rows = await tx<PendingScheduleActionRow[]>`
    SELECT id, type, payload, expires_at
    FROM pending_actions
    WHERE owner_id = ${ownerId}::uuid
      AND status = 'pending'
      AND type = ${CUSTOMER_BOOKING_DRAFT_TYPE}
      AND expires_at > now()
    ORDER BY created_at DESC
    LIMIT 10;
  `;
  const matched = rows.find((row) =>
    matchesBookingDraftScope(row.payload, { channel, chatType, chatId, senderId })
  );
  if (!matched) return null;
  return {
    ...matched,
    payload: parseCustomerBookingDraftPayload(matched.payload),
  };
}

/**
 * Menggantikan draf pengajuan booking sebelumnya khusus untuk scope pelanggan yang sama
 * (kedaluwarsakan draf pending lama, lalu masukkan draf konfirmasi baru berlaku 15 menit).
 */
export async function replaceScopedCustomerBookingDraft(
  tx: Tx,
  params: {
    ownerId: string;
    payload: Record<string, any>;
    scope: ScheduleDraftScope;
  }
): Promise<void> {
  const { ownerId, payload, scope } = params;
  const originMeta = buildScheduleOriginMetadata(scope);
  const channel = originMeta.origin_channel || "whatsapp";
  const chatType = originMeta.origin_chat_type || "private";
  const chatId = originMeta.origin_chat_id || scope.senderId?.trim() || "";
  const senderId = originMeta.created_by_sender_id || "";

  if (senderId) {
    const activeRows = await tx<PendingScheduleActionRow[]>`
      SELECT id, type, payload, expires_at
      FROM pending_actions
      WHERE owner_id = ${ownerId}::uuid
        AND status = 'pending'
        AND type = ${CUSTOMER_BOOKING_DRAFT_TYPE};
    `;
    const matchedIds = activeRows
      .filter((row) => matchesBookingDraftScope(row.payload, { channel, chatType, chatId, senderId }))
      .map((row) => row.id);

    if (matchedIds.length > 0) {
      await tx`
        UPDATE pending_actions
        SET status = 'expired',
            updated_at = now()
        WHERE owner_id = ${ownerId}::uuid
          AND status = 'pending'
          AND id = ANY(${appSql.array(matchedIds)}::uuid[]);
      `;
    }
  }

  const scopedPayload = {
    ...payload,
    ...originMeta,
    origin_sender_id: senderId,
  };

  await tx`
    INSERT INTO pending_actions (owner_id, type, payload, status, expires_at)
    VALUES (
      ${ownerId}::uuid,
      ${CUSTOMER_BOOKING_DRAFT_TYPE},
      ${appSql.json(scopedPayload as any)},
      'pending',
      now() + interval '15 minutes'
    );
  `;
}

/**
 * Memperbarui status draf booking pelanggan (`confirmed` / `cancelled` / `expired`).
 */
export async function markCustomerBookingDraftStatus(
  tx: Tx,
  actionId: string,
  status: "confirmed" | "cancelled" | "expired"
): Promise<void> {
  await tx`
    UPDATE pending_actions
    SET status = ${status},
        updated_at = now()
    WHERE id = ${actionId}::uuid;
  `;
}
