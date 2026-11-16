import type { Tx } from "../../../../db/client";
import type {
  ListModerationLogsFilter,
  ModerationViolationLogRecord,
} from "../moderation-tracking.types";

/**
 * Mengambil riwayat detail pelanggaran moderasi per owner_id.
 */
export async function listModerationLogsAction(
  tx: Tx,
  ownerId: string,
  filter?: ListModerationLogsFilter
): Promise<ModerationViolationLogRecord[]> {
  const parsedLimit = parseInt(filter?.limit || "50", 10) || 50;
  const limit = Math.min(200, Math.max(1, parsedLimit));
  const channel =
    filter?.channel === "whatsapp" || filter?.channel === "telegram" ? filter.channel : null;
  const chatId = filter?.chat_id?.trim() || null;
  const senderId = filter?.sender_id?.trim() || null;
  const category = filter?.category?.trim() || null;

  return await tx<ModerationViolationLogRecord[]>`
    SELECT id, owner_id, channel, chat_id, chat_title, sender_id, sender_name,
           category, matched_word, message_text, decision_source, ai_reason,
           strike_number, created_at
    FROM moderation_violation_logs
    WHERE owner_id = ${ownerId}::uuid
      AND (${channel}::text IS NULL OR channel = ${channel})
      AND (${chatId}::text IS NULL OR chat_id = ${chatId})
      AND (${senderId}::text IS NULL OR sender_id = ${senderId})
      AND (${category}::text IS NULL OR category = ${category})
    ORDER BY created_at DESC
    LIMIT ${limit};
  `;
}
