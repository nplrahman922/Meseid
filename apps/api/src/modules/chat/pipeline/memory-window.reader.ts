import { withSystemContext } from "../../../db/client";
import { aiAdapter } from "../../../adapters/ai";
import { saveConversationMessage, getRecentConversationHistory } from "../conversation.model";
import type { AiProviderRuntimeConfig, ConversationTurn } from "../../../adapters/ai/types";
import type { InboundMessageInput } from "../chat.schema";
import { isGroupTarget, resolveConversationThreadId } from "./group-thread.util";

export interface MemoryWindowResult {
  recentTurns: ConversationTurn[];
  memoryDigest?: string;
}

export class MemoryWindowReader {
  /**
   * Mengambil riwayat percakapan terkini, mencatat pesan user baru ke PostgreSQL dalam transaksi singkat,
   * lalu menyusun memory digest DI LUAR transaksi DB agar panggilan AI tidak pernah memicu idle_in_transaction timeout.
   */
  static async processUserMemory(
    payload: InboundMessageInput,
    ownerId: string,
    isOwner: boolean,
    persona: "assistant" | "admin",
    effectiveMessage?: string,
    options?: {
      isVerifiedOwnerSender?: boolean;
      distillModel?: string;
      distillProviderConfig?: AiProviderRuntimeConfig;
      distillTierPolicy?: "free_only" | "paid_allowed";
    }
  ): Promise<MemoryWindowResult> {
    let recentTurns: ConversationTurn[] = [];
    let historySnapshot: ConversationTurn[] = [];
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

    // 1. Transaksi DB singkat (<5ms): hanya baca history + simpan pesan user, lalu langsung tutup koneksi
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

      historySnapshot = history.map((h) => ({
        role: h.role,
        content: h.content,
      }));
      recentTurns = historySnapshot.slice(-8);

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

    // 2. Panggilan AI Memory Distiller berjalan DI LUAR transaksi PostgreSQL menggunakan model aktif owner
    if (historySnapshot.length >= 3) {
      memoryDigest =
        (await aiAdapter.distillConversationContext(historySnapshot, rawUserMessage, {
          modelOverride: options?.distillModel,
          providerConfig: options?.distillProviderConfig,
          tierPolicy: options?.distillTierPolicy,
          timeoutMs: 12000,
        })) || undefined;
    }

    return {
      recentTurns,
      memoryDigest,
    };
  }
}
