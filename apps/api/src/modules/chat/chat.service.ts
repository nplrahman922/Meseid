import { createModuleLogger } from "../../logs";
import type { InboundMessageInput, ProcessInboundResponse } from "./chat.schema";
import { InboundRecorder } from "./pipeline/inbound-recorder";
import { OwnerResolver } from "./pipeline/owner-resolver";
import { ContextLoader } from "./pipeline/context-loader";
import { MemoryWindowReader } from "./pipeline/memory-window.reader";
import { DiscussionOrchestrator } from "./pipeline/discussion-orchestrator";
import { ChatPersister } from "./pipeline/chat-persister";
import { PresetResolver } from "./pipeline/preset-resolver";
import { AccessGate } from "./pipeline/access-gate";
import { isGroupTarget } from "./pipeline/group-thread.util";
import { OperatingHoursEvaluator } from "./pipeline/operating-hours.evaluator";
import { MediaPreprocessor } from "./pipeline/media-preprocessor";
import { ReplyFinalizer } from "./pipeline/reply-finalizer";

const chatLogger = createModuleLogger("chat-service");

export class ChatService {
  determinePersona(arg1: any, arg2: any): "assistant" | "admin" {
    const payload = arg1?.channel ? arg1 : arg2;
    const owner = arg1?.owner_id ? arg1 : arg2;
    return OwnerResolver.determinePersona(payload, owner);
  }

  async resolveEffectiveModel(ownerId: string, persona: "assistant" | "admin" = "admin"): Promise<string> {
    const preset = await PresetResolver.resolveRuntimePreset(ownerId, persona);
    return preset.model_id;
  }

  async processInboundMessage(payload: InboundMessageInput): Promise<ProcessInboundResponse> {
    const startTimeMs = Date.now();
    const quotedText = payload.quoted_text?.trim();
    const callbackText = payload.message_type === "callback" ? payload.callback_data?.trim() : undefined;

    const owner = await OwnerResolver.resolveOrBindOwner(payload);
    if (!owner) return { status: "ignored", reply_text: "", reason: "unregistered_channel" };

    const check = await InboundRecorder.recordOrCheckInboundMessage(payload, owner.owner_id);
    if (!check.shouldProcess) return { status: "ignored", reply_text: "", reason: check.reason };

    try {
      const access = await AccessGate.evaluate(payload, owner.owner_id);
      if (!access.allowed) {
        await ChatPersister.markInboundDone(payload);
        return { status: "ignored", reply_text: "", reason: access.reason };
      }

      if (access.isModerationViolation && access.moderationWarningReply) {
        await ChatPersister.persistModerationViolation({
          ownerId: owner.owner_id,
          payload,
          category: access.moderationCategory,
          matchedWord: access.moderationMatchedWord,
          decisionSource: access.moderationDecisionSource,
          aiReason: access.moderationAiReason,
        });
        return { status: "success", reply_text: access.moderationWarningReply };
      }

      const persona = access.effectivePersona || access.groupPersona || this.determinePersona(payload, owner);
      const isGroup = isGroupTarget({ chatType: payload.chat_type, chatId: payload.chat_id });
      const isOwner = isGroup ? Boolean(access.isVerifiedOwner && persona === "assistant") : persona === "assistant";

      const hoursEval = await OperatingHoursEvaluator.evaluate(owner.owner_id, isOwner, persona);
      if (hoursEval.shouldIntercept && hoursEval.replyMessage) {
        await ChatPersister.persistInboundSuccess(payload, owner, hoursEval.replyMessage, {
          isOwner,
          persona,
          summary: "Balasan otomatis di luar jam operasional",
          intent: "out_of_hours",
        });
        return { status: "success", reply_text: hoursEval.replyMessage };
      }

      const preset = await PresetResolver.resolveRuntimePreset(owner.owner_id, persona);
      const media = await MediaPreprocessor.preprocess({ payload, preset, isOwner, initialText: payload.text?.trim() || callbackText || "" });
      if (media.earlyResponse) return media.earlyResponse;

      const cleanScheduleMessage = media.rawUserMessage;
      const baseMessage = quotedText ? `[Membalas pesan]: "${quotedText}"\n\n[Pesan Pengguna]: ${media.rawUserMessage}` : media.rawUserMessage;
      const senderName = payload.sender_name?.trim();
      const userMessage = isGroup && senderName && baseMessage ? `[${senderName}${isOwner ? " (Owner)" : ""}]: ${baseMessage}` : baseMessage;

      if (!userMessage) {
        await ChatPersister.markInboundFailed(payload, "empty_message");
        return { status: "success", reply_text: persona === "assistant" ? "Halo Bos! Ada yang bisa saya bantu catat untuk pembukuan hari ini?" : `Halo! Selamat datang di ${owner.business_name}. Ada yang bisa kami bantu?` };
      }

      const chatContext = await ContextLoader.loadChatContext(owner, isOwner, { isGroup });
      const memory = await MemoryWindowReader.processUserMemory(payload, owner.owner_id, isOwner, persona, media.rawUserMessage);

      try {
        const discussion = await DiscussionOrchestrator.executeDiscussionLoop({ userMessage, persona, owner, chatContext, memory, effectiveModel: preset.model_id, preset, channel: payload.channel, isGroup, attachments: payload.attachments });
        return await ReplyFinalizer.finalizeAndPersist({ owner, payload, isOwner, isGroup, persona, userMessage: cleanScheduleMessage, rawReply: discussion.reply, aiResult: discussion.aiResult, startTimeMs, responseLanguage: chatContext.responseLanguage });
      } catch (aiErr: any) {
        chatLogger.error(`Gagal memanggil AI Pipeline: ${aiErr.message}`, aiErr, { channel: payload.channel, senderId: payload.sender_id });
        await ChatPersister.markInboundFailed(payload, aiErr.message);
        return { status: "error", reply_text: "Mohon maaf, sistem AI asisten sedang mengalami kendala jaringan. Data belum tersimpan. Silakan coba kirim kembali.", error: aiErr.message };
      }
    } catch (pipelineErr: any) {
      await ChatPersister.markInboundFailed(payload, pipelineErr?.message || "unhandled_pipeline_error").catch(() => {});
      throw pipelineErr;
    }
  }
}

export const chatService = new ChatService();
