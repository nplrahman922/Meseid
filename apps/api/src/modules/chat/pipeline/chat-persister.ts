import { withSystemContext } from "../../../db/client";
import { saveConversationMessage } from "../conversation.model";
import { createModuleLogger } from "../../../logs";
import type { AiChatExtractionResult } from "../../../adapters/ai/types";
import type { ChannelOwnerResolution } from "./owner-resolver";
import type { InboundMessageInput } from "../chat.schema";
import { resolveConversationThreadId } from "./group-thread.util";
import { recordModerationViolationAction } from "../moderation/record-moderation-violation.action";
import {
  resolveInboundPersistMetadata,
  type PersistInboundMetadataOptions,
} from "./schedule-reply-metadata.helper";
import {
  publishAdminRealtimeEvent,
  publishOwnerRealtimeEvent,
  type OwnerRealtimeDomain,
} from "../../realtime";

const chatLogger = createModuleLogger("chat-persister");

export class ChatPersister {
  /**
   * Menyimpan balasan AI ke tabel conversation_messages, mencatat chat_logs analitik,
   * dan memperbarui status inbound_messages menjadi 'done'.
   */
  static async persistAssistantResponse(params: {
    owner: ChannelOwnerResolution;
    payload: InboundMessageInput;
    isOwner: boolean;
    persona: "assistant" | "admin";
    finalReply: string;
    aiResult: AiChatExtractionResult;
  }): Promise<void> {
    const { owner, payload, isOwner, persona, finalReply, aiResult } = params;

    const threadId = resolveConversationThreadId(payload);

    await withSystemContext(async (tx) => {
      await saveConversationMessage(tx, {
        ownerId: owner.owner_id,
        channel: payload.channel,
        senderId: threadId,
        isOwner,
        persona,
        role: "assistant",
        content: finalReply,
      });

      await tx`
        INSERT INTO chat_logs (
          owner_id, channel, external_sender_id, summary, intent, sentiment
        )
        VALUES (
          ${owner.owner_id},
          ${payload.channel},
          ${payload.sender_id},
          ${aiResult.summary || "Percakapan pesan bot"},
          ${aiResult.intent || "general"},
          ${aiResult.sentiment || "neutral"}
        );
      `;

      await tx`
        UPDATE inbound_messages
        SET status = 'done',
            updated_at = now()
        WHERE channel = ${payload.channel} AND external_message_id = ${payload.external_message_id};
      `;
    });

    const ownerDomains: OwnerRealtimeDomain[] = ["beranda", "kanal", "langganan"];
    const intent = String(aiResult.intent || "").toLowerCase();
    if (intent.includes("transaction") || intent.includes("finance") || intent.includes("report")) {
      ownerDomains.push("keuangan", "dokumen");
    }
    if (intent.includes("schedule") || intent.includes("booking")) {
      ownerDomains.push("jadwal");
    }
    publishOwnerRealtimeEvent(owner.owner_id, ownerDomains, "chat_assistant_response");
    publishAdminRealtimeEvent(["admin-overview", "admin-tokens"], "chat_assistant_response");
  }

  /**
   * Menyimpan balasan deterministik (di luar jam operasional / jadwal) ke conversation_messages,
   * mencatat ke chat_logs analitik, dan memperbarui status inbound_messages menjadi 'done'.
   */
  static async persistInboundSuccess(
    payload: InboundMessageInput,
    owner: ChannelOwnerResolution,
    replyMessage: string,
    options?: PersistInboundMetadataOptions
  ): Promise<void> {
    const threadId = resolveConversationThreadId(payload);
    const meta = resolveInboundPersistMetadata(options);

    await withSystemContext(async (tx) => {
      if (payload.text) {
        await saveConversationMessage(tx, {
          ownerId: owner.owner_id,
          channel: payload.channel,
          senderId: threadId,
          isOwner: meta.isOwner,
          persona: meta.persona,
          role: "user",
          content: payload.text,
        });
      }

      await saveConversationMessage(tx, {
        ownerId: owner.owner_id,
        channel: payload.channel,
        senderId: threadId,
        isOwner: meta.isOwner,
        persona: meta.persona,
        role: "assistant",
        content: replyMessage,
      });

      await tx`
        INSERT INTO chat_logs (
          owner_id, channel, external_sender_id, summary, intent, sentiment
        )
        VALUES (
          ${owner.owner_id},
          ${payload.channel},
          ${payload.sender_id},
          ${meta.summary},
          ${meta.intent},
          ${meta.sentiment}
        );
      `;

      await tx`
        UPDATE inbound_messages
        SET status = 'done',
            updated_at = now()
        WHERE channel = ${payload.channel} AND external_message_id = ${payload.external_message_id};
      `;
    });

    const ownerDomains: OwnerRealtimeDomain[] = ["beranda", "kanal"];
    if (meta.intent === "transaction_confirm") {
      ownerDomains.push("keuangan", "dokumen");
    } else if (meta.intent === "schedule") {
      ownerDomains.push("jadwal");
    } else if (meta.intent === "quota_limit") {
      ownerDomains.push("langganan", "persona");
    }
    publishOwnerRealtimeEvent(owner.owner_id, ownerDomains, `chat_${meta.intent}`);
    publishAdminRealtimeEvent(["admin-overview"], `chat_${meta.intent}`);
  }

  /**
   * Mencatat pelanggaran moderasi ke moderation_sender_strikes & moderation_violation_logs per owner_id,
   * mencatat ringkasan ke chat_logs, dan menandai pesan inbound selesai ('done') tanpa auto-block.
   */
  static async persistModerationViolation(params: {
    ownerId: string;
    payload: InboundMessageInput;
    category?: string;
    matchedWord?: string;
    decisionSource?: "hard_block" | "ai_verified";
    aiReason?: string;
    moderatedMessageText?: string;
  }): Promise<void> {
    const {
      ownerId,
      payload,
      category,
      matchedWord,
      decisionSource,
      aiReason,
      moderatedMessageText,
    } = params;
    await withSystemContext(async (tx) => {
      const { strikeNumber } = await recordModerationViolationAction(tx, {
        ownerId,
        channel: payload.channel,
        chatId: payload.chat_id,
        chatTitle: payload.chat_title,
        senderId: payload.sender_id,
        senderName: payload.sender_name,
        category: category || "profanity",
        matchedWord,
        messageText: moderatedMessageText || payload.text,
        decisionSource,
        aiReason,
      });

      await tx`
        INSERT INTO chat_logs (
          owner_id, channel, external_sender_id, summary, intent, sentiment
        )
        VALUES (
          ${ownerId}::uuid,
          ${payload.channel},
          ${payload.sender_id},
          ${`Pelanggaran moderasi otomatis (${category || "umum"}, strike #${strikeNumber})`},
          'moderation_violation',
          'negative'
        );
      `;

      await tx`
        UPDATE inbound_messages
        SET status = 'done',
            updated_at = now()
        WHERE channel = ${payload.channel} AND external_message_id = ${payload.external_message_id};
      `;
    });

    publishOwnerRealtimeEvent(ownerId, ["kanal", "beranda"], "moderation_violation");
    publishAdminRealtimeEvent(["admin-ops", "admin-overview"], "moderation_violation");
  }

  /**
   * Menandai pesan inbound selesai ('done') untuk kasus diabaikan oleh AccessGate
   * atau balasan media statis agar baris tidak tertahan di status 'processing'.
   */
  static async markInboundDone(payload: InboundMessageInput): Promise<void> {
    await withSystemContext(async (tx) => {
      await tx`
        UPDATE inbound_messages
        SET status = 'done',
            updated_at = now()
        WHERE channel = ${payload.channel} AND external_message_id = ${payload.external_message_id};
      `;
    });
  }

  /**
   * Menandai pesan inbound sebagai 'failed' jika terjadi kendala saat pemrosesan.
   */
  static async markInboundFailed(payload: InboundMessageInput, errorReason?: string): Promise<void> {
    chatLogger.warn(`Menandai inbound message ${payload.external_message_id} sebagai failed: ${errorReason || "unknown"}`);
    await withSystemContext(async (tx) => {
      await tx`
        UPDATE inbound_messages
        SET status = 'failed',
            updated_at = now()
        WHERE channel = ${payload.channel} AND external_message_id = ${payload.external_message_id};
      `;
    });
  }
}
