import type { InboundMessageInput } from "../chat.schema";

/**
 * Mengevaluasi apakah pesan grup lolos aturan trigger_mode ('mention_or_reply' vs langsung jawab).
 */
export function passesGroupTriggerGate(
  payload: InboundMessageInput,
  triggerMode?: string | null
): boolean {
  if (triggerMode !== "mention_or_reply") {
    return true;
  }

  const cleanBotId = payload.bot_id.replace(/[^0-9]/g, "");
  const botUsernameLower = payload.bot_username?.replace(/^@/, "").toLowerCase();
  const rawText = payload.text || "";

  const hasTokenMention = (handle?: string): boolean => {
    if (!handle) return false;
    const escaped = handle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(^|\\s)@${escaped}(?=$|\\s|[.,!?:;])`, "i").test(rawText);
  };

  const hasTextMention =
    hasTokenMention(cleanBotId) ||
    hasTokenMention(botUsernameLower) ||
    hasTokenMention(payload.bot_id);

  const isMentioned = Boolean(payload.is_bot_mentioned) || hasTextMention;
  const isReplyToBot =
    payload.is_reply_to_bot !== undefined
      ? Boolean(payload.is_reply_to_bot)
      : Boolean(payload.quoted_text);

  return isMentioned || isReplyToBot;
}
