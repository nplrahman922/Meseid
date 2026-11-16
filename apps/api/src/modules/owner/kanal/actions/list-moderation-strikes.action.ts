import type { Tx } from "../../../../db/client";
import type {
  ListModerationStrikesFilter,
  ModerationSenderStrikeRecord,
} from "../moderation-tracking.types";

/**
 * Mengambil daftar pelanggar beserta akumulasi strike warning per owner_id.
 */
export async function listModerationStrikesAction(
  tx: Tx,
  ownerId: string,
  filter?: ListModerationStrikesFilter
): Promise<{
  strikes: ModerationSenderStrikeRecord[];
  summary: { total_offenders: number; flagged_three_plus: number };
}> {
  const minWarnings = Math.max(1, parseInt(filter?.min_warnings || "1", 10) || 1);
  const channel =
    filter?.channel === "whatsapp" || filter?.channel === "telegram" ? filter.channel : null;
  const chatId = filter?.chat_id?.trim() || null;

  const rows = await tx<ModerationSenderStrikeRecord[]>`
    SELECT id, owner_id, channel, chat_id, chat_title, sender_id, sender_name,
           warning_count, last_category, last_matched_word, last_violation_at,
           created_at, updated_at
    FROM moderation_sender_strikes
    WHERE owner_id = ${ownerId}::uuid
      AND warning_count >= ${minWarnings}
      AND (${channel}::text IS NULL OR channel = ${channel})
      AND (${chatId}::text IS NULL OR chat_id = ${chatId})
    ORDER BY warning_count DESC, last_violation_at DESC;
  `;

  return {
    strikes: rows,
    summary: {
      total_offenders: rows.length,
      flagged_three_plus: rows.filter((r) => r.warning_count >= 3).length,
    },
  };
}
