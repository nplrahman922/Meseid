import { aiAdapter } from "../../../adapters/ai";
import { createModuleLogger } from "../../../logs";
import type { InboundMessageInput, ProcessInboundResponse } from "../chat.schema";
import { BookkeepingPersister } from "./bookkeeping-persister";
import { ChatPersister } from "./chat-persister";
import type { ChannelOwnerResolution } from "./owner-resolver";
import { resolveOwnerSalutation } from "./owner-salutation.resolver";
import { normalizeCustomerBookingConfig } from "../../owner/jadwal/actions/get-booking-settings.action";
import { guardFakeCustomerBookingReplyLocalized } from "./customer-booking-intent.helper";
import { ScheduleCustomerBookingExecutor } from "./schedule-customer-booking.executor";
import {
  canProcessScheduleInChat,
  guardGroupCalendarAiReply,
} from "./schedule-group-guard.helper";
import { ScheduleOwnerAiExecutor } from "./schedule-owner-ai.executor";
import type { ScheduleDraftScope } from "./schedule-draft-scope.helper";
import { FinanceChatOrchestrator } from "./finance-chat.orchestrator";
import { resolveKbMediaAttachments } from "./kb-media-attachment.resolver";

const finalizerLogger = createModuleLogger("reply-finalizer");

/**
 * Menjalankan sanitasi output AI, intersepsi agenda owner, pencatatan pembukuan,
 * serta persistensi balasan akhir ke PostgreSQL.
 */
export class ReplyFinalizer {
  static async finalizeAndPersist(params: {
    owner: ChannelOwnerResolution;
    payload: InboundMessageInput;
    isOwner: boolean;
    isVerifiedOwnerSender?: boolean;
    isGroup?: boolean;
    persona: "assistant" | "admin";
    userMessage: string;
    rawReply: string;
    aiResult: any;
    startTimeMs: number;
    responseLanguage?: string;
    effectiveModel?: string;
    recentTurns?: Array<{ role: string; content: string }>;
  }): Promise<ProcessInboundResponse> {
    const {
      owner,
      payload,
      isOwner,
      isVerifiedOwnerSender,
      isGroup,
      persona,
      userMessage,
      aiResult,
      startTimeMs,
      responseLanguage,
      effectiveModel,
      recentTurns,
    } = params;
    let finalReply = aiAdapter.sanitizeRawAiReply(params.rawReply);
    const financeExec = await FinanceChatOrchestrator.executeAfterDiscussion({
      owner,
      payload,
      persona,
      isVerifiedOwnerSender: Boolean(isVerifiedOwnerSender),
      userMessage,
      draftReply: finalReply,
      aiResult,
      responseLanguage,
    });
    finalReply = financeExec.replyText;

    const canProcessGroupSchedule = canProcessScheduleInChat({
      isGroup: Boolean(isGroup),
      persona,
    });

    if (financeExec.handledByMcp) {
      // Sudah dieksekusi secara deterministik oleh MCP Keuangan / Pending Actions / Guardrail 3 Kunci
    } else if (isGroup && !canProcessGroupSchedule) {
      const ownerSalutation = resolveOwnerSalutation({
        assistantPersonaPrompt: owner.assistant_persona_prompt,
        ownerName: owner.owner_name,
        senderName: payload.sender_name,
      });
      const guarded = guardGroupCalendarAiReply({
        aiReply: finalReply,
        ownerSalutation,
      });
      if (guarded.blocked) {
        finalReply = guarded.replyText;
      }
    } else if (isOwner) {
      const draftScope: ScheduleDraftScope = {
        channel: payload.channel,
        chatId: payload.chat_id,
        senderId: payload.sender_id,
        senderName: payload.sender_name,
        isGroup: Boolean(isGroup),
        isVerifiedOwnerSender: isVerifiedOwnerSender ?? isOwner,
      };
      const ownerExec = await ScheduleOwnerAiExecutor.execute({
        owner,
        aiReply: finalReply,
        userMessage,
        aiSchedule: aiResult?.schedule,
        draftScope,
      });
      if (ownerExec.handled) {
        finalReply = ownerExec.replyText;
      }
    } else {
      const bookingCfg = normalizeCustomerBookingConfig(owner.customer_booking_config);
      const bookingRes = await ScheduleCustomerBookingExecutor.execute({
        owner,
        payload,
        userMessage,
        aiReply: finalReply,
        aiSchedule: aiResult?.schedule,
        recentTurns,
        isGroup: Boolean(isGroup),
        responseLanguage,
        effectiveModel,
      });
      const bookingHandled = bookingRes.handled;
      if (bookingHandled && bookingRes.replyText) {
        finalReply = bookingRes.replyText;
      }
      if (!bookingHandled) {
        const guardedBooking = await guardFakeCustomerBookingReplyLocalized(
          finalReply,
          bookingCfg.enabled,
          {
            responseLanguage,
            userMessage,
            modelId: effectiveModel,
          }
        );
        if (guardedBooking.blocked) {
          finalReply = guardedBooking.replyText;
        }
      }
    }

    finalReply = aiAdapter.styleChatReply(finalReply, payload.channel);

    const kbAttachments =
      !financeExec.handledByMcp && Array.isArray(aiResult?.kb_media_ids) && aiResult.kb_media_ids.length > 0
        ? await resolveKbMediaAttachments({
            owner,
            isOwner,
            requestedKbIds: aiResult.kb_media_ids,
          })
        : [];
    const outboundAttachments = [...(financeExec.attachments || []), ...kbAttachments];

    try {
      const canPersistLegacyBookkeeping =
        !financeExec.handledByMcp &&
        !financeExec.disableLegacyBookkeeping &&
        persona === "assistant";
      if (canPersistLegacyBookkeeping) {
        await BookkeepingPersister.persistTransactions(
          owner,
          payload,
          "assistant",
          aiResult
        );
      }

      await ChatPersister.persistAssistantResponse({
        owner,
        payload,
        isOwner: isVerifiedOwnerSender ?? isOwner,
        persona,
        finalReply,
        aiResult,
      });

      finalizerLogger.info(`Inbound message sukses diproses dalam ${Date.now() - startTimeMs}ms`, {
        channel: payload.channel,
        senderId: payload.sender_id,
        persona,
        intent: aiResult.intent,
      });

      return {
        status: "success",
        reply_text: finalReply,
        ...(outboundAttachments.length > 0 ? { attachments: outboundAttachments } : {}),
      };
    } catch (dbErr: any) {
      finalizerLogger.error(`Gagal menyimpan data transaksi: ${dbErr.message}`, dbErr, {
        ownerId: owner.owner_id,
        channel: payload.channel,
        externalMessageId: payload.external_message_id,
      });

      await ChatPersister.markInboundFailed(payload, dbErr.message);

      return {
        status: "error",
        reply_text:
          "Mohon maaf, terjadi kendala saat menyimpan pembukuan Anda. Data belum tersimpan. Silakan coba kembali sesaat lagi.",
        error: dbErr.message,
      };
    }
  }
}
