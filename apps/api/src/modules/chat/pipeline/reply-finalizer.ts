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
import { filterKbIdsByCooldown, markKbMediaSent } from "./kb-media-cooldown.guard";
import { resolveFinalReplyBubbles } from "../../../adapters/ai/extractor/reply-bubbles.normalizer";
import { publishOwnerRealtimeEvent, type OwnerRealtimeDomain } from "../../realtime";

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
    multiBubbleReplyEnabled?: boolean;
    allowFinanceMcp?: boolean;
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
        aiSchedules: aiResult?.schedules,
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
    const replyBubbles = resolveFinalReplyBubbles({
      enabled: params.multiBubbleReplyEnabled !== false,
      isGroup: Boolean(isGroup),
      persona,
      rawBubbles: financeExec.handledByMcp ? undefined : aiResult?.reply_bubbles,
      finalReply,
      styleBubble: (text) => aiAdapter.styleChatReply(text, payload.channel),
    });

    let kbAttachments: Awaited<ReturnType<typeof resolveKbMediaAttachments>> = [];
    if (!financeExec.handledByMcp && Array.isArray(aiResult?.kb_media_ids) && aiResult.kb_media_ids.length > 0) {
      const chatScope = payload.chat_id || payload.sender_id;
      const cooldownRes = await filterKbIdsByCooldown({
        ownerId: owner.owner_id,
        channel: payload.channel,
        chatScope,
        userMessage,
        requestedKbIds: aiResult.kb_media_ids,
      });
      if (cooldownRes.suppressedKbIds.length > 0) {
        finalizerLogger.info("Menahan pengiriman ulang foto KB duplikat (cooldown aktif)", {
          ownerId: owner.owner_id,
          channel: payload.channel,
          senderId: payload.sender_id,
          suppressedKbIds: cooldownRes.suppressedKbIds,
        });
      }
      if (cooldownRes.allowedKbIds.length > 0) {
        kbAttachments = await resolveKbMediaAttachments({
          owner,
          isOwner,
          requestedKbIds: cooldownRes.allowedKbIds,
        });
        const sentKbIds = kbAttachments
          .map((att) => att.kb_id)
          .filter((id): id is string => Boolean(id));
        if (sentKbIds.length > 0) {
          await markKbMediaSent({
            ownerId: owner.owner_id,
            channel: payload.channel,
            chatScope,
            kbIds: sentKbIds,
          });
        }
      }
    }
    const outboundAttachments = [...(financeExec.attachments || []), ...kbAttachments];

    try {
      const canPersistLegacyBookkeeping =
        !financeExec.handledByMcp &&
        !financeExec.disableLegacyBookkeeping &&
        params.allowFinanceMcp !== false &&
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

      const extraDomains = new Set<OwnerRealtimeDomain>();
      if (financeExec.handledByMcp || canPersistLegacyBookkeeping) {
        extraDomains.add("keuangan");
        extraDomains.add("dokumen");
      }
      if (aiResult?.schedule || (Array.isArray(aiResult?.schedules) && aiResult.schedules.length > 0)) {
        extraDomains.add("jadwal");
      }
      if (extraDomains.size > 0) {
        extraDomains.add("beranda");
        publishOwnerRealtimeEvent(owner.owner_id, Array.from(extraDomains), "reply_finalizer_mutation");
      }

      finalizerLogger.info(`Inbound message sukses diproses dalam ${Date.now() - startTimeMs}ms`, {
        channel: payload.channel,
        senderId: payload.sender_id,
        persona,
        intent: aiResult.intent,
      });

      return {
        status: "success",
        reply_text: finalReply,
        ...(replyBubbles && replyBubbles.length > 1 ? { reply_bubbles: replyBubbles } : {}),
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
