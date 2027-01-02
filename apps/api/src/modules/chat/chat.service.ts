import { createModuleLogger } from "../../logs";
import { withSystemContext } from "../../db/client";
import { getOwnerSubscriptionTierAction } from "../owner/personalisasi/presets/actions/get-owner-subscription-tier.action";
import { checkAiAllowanceAction } from "../billing/actions/check-ai-allowance.action";
import { detectInboundFormat } from "../documents/parsers/inbound-file.parser";
import type { InboundMessageInput, ProcessInboundResponse } from "./chat.schema";
import { InboundRecorder } from "./pipeline/inbound-recorder";
import { OwnerResolver } from "./pipeline/owner-resolver";
import { ContextLoader } from "./pipeline/context-loader";
import { MemoryWindowReader } from "./pipeline/memory-window.reader";
import { DiscussionOrchestrator } from "./pipeline/discussion-orchestrator";
import { ChatPersister } from "./pipeline/chat-persister";
import { PresetResolver } from "./pipeline/preset-resolver";
import { AccessGate } from "./pipeline/access-gate";
import { evaluateSafetyThreatGuard } from "./moderation/safety-threat-guard";
import { recordUnansweredQuestionSafely } from "./pipeline/discussion-fallback.helper";
import { resolveAssistantAccess } from "./pipeline/assistant-access.resolver";
import { isGroupTarget } from "./pipeline/group-thread.util";
import { OperatingHoursEvaluator } from "./pipeline/operating-hours.evaluator";
import { MediaPreprocessor } from "./pipeline/media-preprocessor";
import { ReplyFinalizer } from "./pipeline/reply-finalizer";
import { FinanceChatOrchestrator } from "./pipeline/finance-chat.orchestrator";
import { ScheduleCustomerBookingExecutor } from "./pipeline/schedule-customer-booking.executor";
import { tryProcessOwnerScheduleFastPath } from "./pipeline/schedule-owner-fastpath.helper";
import { tryProcessOwnerFollowupFastPath } from "./pipeline/followup-owner-fastpath.helper";
import { cancelPendingFollowupsOnCustomerReplyAction } from "../owner/followup/actions/cancel-pending-on-customer-reply.action";
import { aiAdapter } from "../../adapters/ai";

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
    if (owner.owner_status !== "active" || (owner.user_status && owner.user_status !== "active")) {
      chatLogger.warn(`Pesan masuk ditolak: akun tenant ${owner.owner_id} berstatus non-aktif/suspended.`, {
        ownerId: owner.owner_id,
        ownerStatus: owner.owner_status,
        channel: payload.channel,
      });
      return { status: "ignored", reply_text: "", reason: "account_suspended" };
    }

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
          moderatedMessageText: access.moderatedText,
        });
        return { status: "success", reply_text: access.moderationWarningReply };
      }

      const persona = access.effectivePersona || access.groupPersona || this.determinePersona(payload, owner);
      const isGroup = isGroupTarget({ chatType: payload.chat_type, chatId: payload.chat_id });
      const { hasAssistantAccess, isVerifiedOwnerSender } = resolveAssistantAccess({
        persona,
        isGroup,
        isVerifiedOwner: access.isVerifiedOwner,
      });

      const hoursEval = await OperatingHoursEvaluator.evaluate(
        owner.owner_id,
        hasAssistantAccess,
        persona,
        new Date(),
        Boolean(access.bypassOperatingHours)
      );
      if (hoursEval.shouldIntercept && hoursEval.replyMessage) {
        await ChatPersister.persistInboundSuccess(payload, owner, hoursEval.replyMessage, {
          isOwner: isVerifiedOwnerSender,
          persona,
          summary: "Balasan otomatis di luar jam operasional",
          intent: "out_of_hours",
        });
        return { status: "success", reply_text: hoursEval.replyMessage };
      }

      const preset = await PresetResolver.resolveRuntimePreset(owner.owner_id, persona);
      const hasDocAttachment = Boolean(
        payload.attachments?.some((a) => {
          if (a.file_type === "document") return true;
          if (a.file_type === "photo" || a.file_type === "audio") return false;
          const fmt = detectInboundFormat(a.mime_type, a.file_name);
          return fmt !== "image" && fmt !== "unknown";
        })
      );
      const isProForDoc = hasDocAttachment
        ? await withSystemContext((tx) => getOwnerSubscriptionTierAction(tx, owner.owner_id)).then((s) => s.is_pro)
        : undefined;
      const media = await MediaPreprocessor.preprocess({
        payload,
        preset,
        isOwner: hasAssistantAccess,
        isPro: isProForDoc,
        ownerId: owner.owner_id,
        requestId: payload.external_message_id,
        initialText: payload.text?.trim() || callbackText || "",
        preTranscribedAudioText: access.preTranscribedAudioText,
      });
      if (media.earlyResponse) return media.earlyResponse;

      const cleanScheduleMessage = media.rawUserMessage;
      const baseMessage = quotedText ? `[Membalas pesan]: "${quotedText}"\n\n[Pesan Pengguna]: ${media.rawUserMessage}` : media.rawUserMessage;
      const senderName = payload.sender_name?.trim();
      const userMessage = isGroup && senderName && baseMessage ? `[${senderName}${isVerifiedOwnerSender ? " (Owner)" : ""}]: ${baseMessage}` : baseMessage;

      if (!userMessage) {
        await ChatPersister.markInboundFailed(payload, "empty_message");
        return { status: "success", reply_text: persona === "assistant" ? "Halo Bos! Ada yang bisa saya bantu hari ini?" : `Halo! Selamat datang di ${owner.business_name}. Ada yang bisa kami bantu?` };
      }

      const threatGuard = evaluateSafetyThreatGuard(cleanScheduleMessage || userMessage, owner.business_name);
      if (threatGuard.blocked && threatGuard.replyText) {
        await ChatPersister.persistInboundSuccess(payload, owner, threatGuard.replyText, {
          isOwner: isVerifiedOwnerSender,
          persona,
          summary: `Penolakan keamanan pra-LLM (${threatGuard.reason})`,
          intent: "general",
        });
        if (persona === "admin") {
          await recordUnansweredQuestionSafely(owner.owner_id, cleanScheduleMessage || userMessage, {
            channel: payload.channel,
            reason: "out_of_scope",
          });
        }
        return { status: "success", reply_text: threatGuard.replyText };
      }

      const chatContext = await ContextLoader.loadChatContext(owner, hasAssistantAccess, {
        channel: payload.channel,
        isGroup,
        chatId: payload.chat_id,
        senderId: payload.sender_id,
        userMessage: cleanScheduleMessage,
        subPersonaId: access.subPersonaId,
      });

      const hasPhotoAttachment = Boolean(
        payload.attachments?.some((a) => a.file_type === "photo" || a.mime_type?.startsWith("image/"))
      );
      const financePrep = await FinanceChatOrchestrator.prepareContext({
        owner,
        persona,
        isVerifiedOwnerSender,
        chatId: payload.chat_id,
        userMessage: cleanScheduleMessage,
        hasPhotoAttachment,
        responseLanguage: chatContext.responseLanguage,
        allowFinanceMcp: chatContext.financeMcpEnabled,
      });
      if (financePrep.earlyBlockReply) {
        await ChatPersister.persistInboundSuccess(payload, owner, financePrep.earlyBlockReply, {
          isOwner: isVerifiedOwnerSender,
          persona,
          summary: `Penolakan akses MCP (${financePrep.blockedReason})`,
          intent: "inquiry",
        });
        return { status: "success", reply_text: financePrep.earlyBlockReply };
      }

      const financeFastPending = await FinanceChatOrchestrator.tryProcessPendingFastPath({
        owner,
        payload,
        persona,
        isVerifiedOwnerSender,
        userMessage: cleanScheduleMessage,
        hasPhotoAttachment,
        responseLanguage: chatContext.responseLanguage,
      });
      if (financeFastPending?.handled) {
        await ChatPersister.persistInboundSuccess(payload, owner, financeFastPending.replyText, {
          isOwner: isVerifiedOwnerSender,
          persona,
          summary: "Eksekusi konfirmasi dua langkah pembukuan",
          intent: "transaction_confirm",
        });
        return {
          status: "success",
          reply_text: financeFastPending.replyText,
          attachments: financeFastPending.attachments,
        };
      }

      if (hasAssistantAccess) {
        const ownerFollowupFast = await tryProcessOwnerFollowupFastPath({
          owner,
          channel: payload.channel,
          userMessage: callbackText || cleanScheduleMessage,
        });
        if (ownerFollowupFast.handled && ownerFollowupFast.replyText) {
          const styledReply = aiAdapter.styleChatReply(ownerFollowupFast.replyText, payload.channel);
          await ChatPersister.persistInboundSuccess(payload, owner, styledReply, {
            isOwner: isVerifiedOwnerSender,
            persona,
            summary: "Keputusan cepat prospek follow-up owner",
            intent: "followup",
          });
          return { status: "success", reply_text: styledReply };
        }

        const ownerScheduleFast = await tryProcessOwnerScheduleFastPath({
          owner,
          userMessage: cleanScheduleMessage,
          draftScope: {
            channel: payload.channel,
            chatId: payload.chat_id,
            senderId: payload.sender_id,
            senderName: payload.sender_name,
            isGroup,
            isVerifiedOwnerSender,
          },
        });
        if (ownerScheduleFast.handled && ownerScheduleFast.replyText) {
          const styledReply = aiAdapter.styleChatReply(ownerScheduleFast.replyText, payload.channel);
          await ChatPersister.persistInboundSuccess(payload, owner, styledReply, {
            isOwner: isVerifiedOwnerSender,
            persona,
            summary:
              ownerScheduleFast.decision === "confirm"
                ? "Konfirmasi cepat draf jadwal owner"
                : "Pembatalan cepat draf jadwal owner",
            intent: "schedule",
          });
          return { status: "success", reply_text: styledReply };
        }
      } else {
        if (!isGroup && payload.sender_id) {
          void cancelPendingFollowupsOnCustomerReplyAction({
            ownerId: owner.owner_id,
            channel: payload.channel,
            customerSenderId: payload.sender_id,
          });
        }
        const customerBookingFast = await ScheduleCustomerBookingExecutor.tryProcessPendingFastPath({
          owner,
          payload,
          userMessage: cleanScheduleMessage,
          isGroup,
          responseLanguage: chatContext.responseLanguage,
          effectiveModel: preset.model_id,
        });
        if (customerBookingFast.handled && customerBookingFast.replyText) {
          const styledReply = aiAdapter.styleChatReply(customerBookingFast.replyText, payload.channel);
          await ChatPersister.persistInboundSuccess(payload, owner, styledReply, {
            isOwner: isVerifiedOwnerSender,
            persona,
            summary: "Eksekusi konfirmasi dua langkah booking pelanggan",
            intent: "schedule",
          });
          return { status: "success", reply_text: styledReply };
        }
      }

      const memory = await MemoryWindowReader.processUserMemory(
        payload,
        owner.owner_id,
        hasAssistantAccess,
        persona,
        media.rawUserMessage,
        {
          isVerifiedOwnerSender,
          distillModel: preset.model_id,
          distillProviderConfig: preset.provider_config,
          distillTierPolicy: preset.tier_required === "pro" ? "paid_allowed" : "free_only",
        }
      );

      const aiAllowance = await withSystemContext((tx) =>
        checkAiAllowanceAction(tx, owner.owner_id, {
          isPaidModel: preset.tier_required === "pro",
          isOwner: hasAssistantAccess,
        })
      );
      if (!aiAllowance.allowed && aiAllowance.blockReply) {
        await ChatPersister.persistInboundSuccess(payload, owner, aiAllowance.blockReply, {
          isOwner: isVerifiedOwnerSender,
          persona,
          summary: `Penahanan kuota AI (${aiAllowance.blockReason})`,
          intent: "quota_limit",
        });
        return { status: "success", reply_text: aiAllowance.blockReply };
      }

      try {
        const discussion = await DiscussionOrchestrator.executeDiscussionLoop({
          userMessage,
          persona,
          owner,
          chatContext: {
            ...chatContext,
            injectedFinanceSkills: financePrep.injectedFinanceSkills,
            financeTools: financePrep.financeTools,
          },
          memory,
          effectiveModel: preset.model_id,
          requestId: payload.external_message_id,
          preset,
          channel: payload.channel,
          isGroup,
          attachments: payload.attachments,
        });
        return await ReplyFinalizer.finalizeAndPersist({
          owner,
          payload,
          isOwner: hasAssistantAccess,
          isVerifiedOwnerSender,
          isGroup,
          persona,
          userMessage: cleanScheduleMessage,
          rawReply: discussion.reply,
          aiResult: discussion.aiResult,
          startTimeMs,
          responseLanguage: chatContext.responseLanguage,
          effectiveModel: preset.model_id,
          multiBubbleReplyEnabled: chatContext.multiBubbleReplyEnabled,
          allowFinanceMcp: chatContext.financeMcpEnabled,
          recentTurns: memory.recentTurns,
        });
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
