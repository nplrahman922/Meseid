import type { Tx } from "../../../db/client";
import type { ModerationCategory } from "./moderation.types";

export interface RecordModerationViolationInput {
  ownerId: string;
  channel: "whatsapp" | "telegram";
  chatId: string;
  chatTitle?: string;
  senderId: string;
  senderName?: string;
  category: ModerationCategory | string;
  matchedWord?: string;
  messageText?: string;
  decisionSource?: "hard_block" | "ai_verified";
  aiReason?: string;
}

/**
 * Mencatat pelanggaran moderasi ke `moderation_sender_strikes` dan `moderation_violation_logs`
 * per `owner_id` secara atomik tanpa melakukan pemblokiran otomatis (blokir manual oleh Owner).
 */
export async function recordModerationViolationAction(
  tx: Tx,
  input: RecordModerationViolationInput
): Promise<{ strikeNumber: number }> {
  const safeCategory = ["sara", "profanity", "spam", "custom"].includes(input.category)
    ? input.category
    : "profanity";
  const decisionSource = input.decisionSource === "ai_verified" ? "ai_verified" : "hard_block";
  const chatTitle = input.chatTitle?.trim() || null;
  const senderName = input.senderName?.trim() || null;
  const matchedWord = input.matchedWord?.trim() || null;
  const messageText = input.messageText?.trim()?.slice(0, 2000) || null;
  const aiReason = input.aiReason?.trim()?.slice(0, 500) || null;

  const [strikeRow] = await tx<{ warning_count: number }[]>`
    INSERT INTO moderation_sender_strikes (
      owner_id, channel, chat_id, chat_title, sender_id, sender_name,
      warning_count, last_category, last_matched_word, last_violation_at, updated_at
    )
    VALUES (
      ${input.ownerId}::uuid,
      ${input.channel},
      ${input.chatId},
      ${chatTitle},
      ${input.senderId},
      ${senderName},
      1,
      ${safeCategory},
      ${matchedWord},
      now(),
      now()
    )
    ON CONFLICT (owner_id, channel, chat_id, sender_id) DO UPDATE SET
      warning_count = moderation_sender_strikes.warning_count + 1,
      chat_title = COALESCE(EXCLUDED.chat_title, moderation_sender_strikes.chat_title),
      sender_name = COALESCE(EXCLUDED.sender_name, moderation_sender_strikes.sender_name),
      last_category = EXCLUDED.last_category,
      last_matched_word = EXCLUDED.last_matched_word,
      last_violation_at = now(),
      updated_at = now()
    RETURNING warning_count;
  `;

  const strikeNumber = strikeRow?.warning_count || 1;

  await tx`
    INSERT INTO moderation_violation_logs (
      owner_id, channel, chat_id, chat_title, sender_id, sender_name,
      category, matched_word, message_text, decision_source, ai_reason, strike_number
    )
    VALUES (
      ${input.ownerId}::uuid,
      ${input.channel},
      ${input.chatId},
      ${chatTitle},
      ${input.senderId},
      ${senderName},
      ${safeCategory},
      ${matchedWord},
      ${messageText},
      ${decisionSource},
      ${aiReason},
      ${strikeNumber}
    );
  `;

  return { strikeNumber };
}
