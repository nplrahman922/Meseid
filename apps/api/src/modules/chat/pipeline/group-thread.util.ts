import type { InboundMessageInput } from "../chat.schema";

/**
 * Menentukan secara seragam apakah payload atau target kanal berasal dari grup/supergroup.
 */
export function isGroupTarget(params: {
  chatType?: string | null;
  chatId?: string | null;
  targetType?: string | null;
}): boolean {
  if (params.targetType === "group") return true;
  if (params.chatType === "group" || params.chatType === "supergroup") return true;
  if (params.chatId?.endsWith("@g.us")) return true;
  if (params.chatId?.startsWith("-")) return true;
  return false;
}

/**
 * Menentukan ID thread percakapan untuk memori & analisis perilaku:
 * grup/supergroup memakai chat_id, sedangkan percakapan privat memakai sender_id.
 */
export function resolveConversationThreadId(
  payload: Pick<InboundMessageInput, "chat_type" | "chat_id" | "sender_id">
): string {
  return isGroupTarget({ chatType: payload.chat_type, chatId: payload.chat_id })
    ? payload.chat_id
    : payload.sender_id;
}
