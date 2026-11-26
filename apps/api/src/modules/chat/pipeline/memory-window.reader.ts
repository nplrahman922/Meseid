import { withSystemContext } from "../../../db/client";
import { aiAdapter } from "../../../adapters/ai";
import { saveConversationMessage, getRecentConversationHistory } from "../conversation.model";
import type { ConversationTurn } from "../../../adapters/ai/types";
import type { InboundMessageInput } from "../chat.schema";
import { isGroupTarget, resolveConversationThreadId } from "./group-thread.util";

export interface MemoryWindowResult {
  recentTurns: ConversationTurn[];
  memoryDigest?: string;
}

export class MemoryWindowReader {
  /**
   * Mengambil riwayat percakapan terkini, menyusun memory digest jika percakapan >= 3 pesan,
   * dan mencatat pesan user baru ke tabel conversation_messages.
   */
  static async processUserMemory(
    payload: InboundMessageInput,
    ownerId: string,
    isOwner: boolean,
    persona: "assistant" | "admin",
    effectiveMessage?: string,
    options?: { isVerifiedOwnerSender?: boolean }
  ): Promise<MemoryWindowResult> {
    let recentTurns: ConversationTurn[] = [];
    let memoryDigest: string | undefined;
    const isVerifiedOwner = options?.isVerifiedOwnerSender ?? isOwner;
    const rawUserMessage = effectiveMessage?.trim() || payload.text?.trim() || "";
    const quoted = payload.quoted_text?.trim();
    const isGroup = isGroupTarget({ chatType: payload.chat_type, chatId: payload.chat_id });
    const senderName = payload.sender_name?.trim();
    const baseText = quoted
      ? `[Membalas pesan]: "${quoted}"\n\n[Pesan]: ${rawUserMessage}`
      : rawUserMessage;
    const userMessage =
      isGroup && senderName && !baseText.startsWith(`[${senderName}]`)
        ? `[${senderName}${isVerifiedOwner ? " (Owner)" : ""}]: ${baseText}`
        : baseText;

    const threadId = resolveConversationThreadId(payload);
    const historyScope = isGroup
      ? undefined
      : persona === "assistant"
      ? "thread_all_personas"
      : "thread_admin_safe";

    await withSystemContext(async (tx) => {
      const history = await getRecentConversationHistory(tx, {
        ownerId,
        channel: payload.channel,
        senderId: threadId,
        isOwner,
        limit: 30,
        includeAllAssistantTurns: isGroup && persona === "assistant",
        historyScope,
      });

      recentTurns = history.slice(-8).map((h) => ({
        role: h.role,
        content: h.content,
      }));

      if (history.length >= 3) {
        memoryDigest = (await aiAdapter.distillConversationContext(history)) || undefined;
      }

      await saveConversationMessage(tx, {
        ownerId,
        channel: payload.channel,
        senderId: threadId,
        isOwner: isVerifiedOwner,
        persona,
        role: "user",
        content: userMessage,
      });
    });

    return {
      recentTurns,
      memoryDigest,
    };
  }
}
