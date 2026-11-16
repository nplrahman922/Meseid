import { aiAdapter } from "../../../adapters/ai";
import { createModuleLogger } from "../../../logs";
import type { InboundMessageInput, ProcessInboundResponse } from "../chat.schema";
import { BookkeepingPersister } from "./bookkeeping-persister";
import { ChatPersister } from "./chat-persister";
import type { ChannelOwnerResolution } from "./owner-resolver";
import { resolveOwnerSalutation } from "./owner-salutation.resolver";
import { normalizeCustomerBookingConfig } from "../../owner/jadwal/actions/get-booking-settings.action";
import { guardFakeCustomerBookingReply } from "./customer-booking-intent.helper";
import {
  formatBookingGuardReply,
  resolveTargetBookingLanguage,
} from "./booking-reply-formatter.util";
import { ScheduleCustomerBookingHandler } from "./schedule-customer-booking.handler";
import { guardGroupCalendarAiReply } from "./schedule-group-guard.helper";
import { ScheduleOwnerAiExecutor } from "./schedule-owner-ai.executor";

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
    isGroup?: boolean;
    persona: "assistant" | "admin";
    userMessage: string;
    rawReply: string;
    aiResult: any;
    startTimeMs: number;
    responseLanguage?: string;
  }): Promise<ProcessInboundResponse> {
    const {
      owner,
      payload,
      isOwner,
      isGroup,
      persona,
      userMessage,
      aiResult,
      startTimeMs,
      responseLanguage,
    } = params;
    let finalReply = aiAdapter.sanitizeRawAiReply(params.rawReply);

    if (isGroup) {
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
      const ownerExec = await ScheduleOwnerAiExecutor.execute({
        owner,
        aiReply: finalReply,
        userMessage,
        aiSchedule: aiResult?.schedule,
      });
      if (ownerExec.handled) {
        finalReply = ownerExec.replyText;
      }
    } else {
      const bookingCfg = normalizeCustomerBookingConfig(owner.customer_booking_config);
      let bookingHandled = false;
      if (aiResult?.schedule?.action === "create") {
        if (bookingCfg.enabled) {
          const bookingFallback = await ScheduleCustomerBookingHandler.handleAiScheduleFallback(
            owner,
            payload,
            userMessage,
            aiResult.schedule,
            { responseLanguage }
          );
          if (bookingFallback.handled && bookingFallback.replyText) {
            finalReply = bookingFallback.replyText;
            bookingHandled = true;
          }
        } else {
          const lang = resolveTargetBookingLanguage({
            responseLanguage,
            userMessage,
            aiReply: finalReply,
          });
          finalReply = formatBookingGuardReply(lang, false);
          bookingHandled = true;
        }
      }
      if (!bookingHandled) {
        const guardedBooking = guardFakeCustomerBookingReply(finalReply, bookingCfg.enabled, {
          responseLanguage,
          userMessage,
        });
        if (guardedBooking.blocked) {
          finalReply = guardedBooking.replyText;
        }
      }
    }

    finalReply = aiAdapter.styleChatReply(finalReply, payload.channel);

    try {
      await BookkeepingPersister.persistTransactions(
        owner,
        payload,
        isOwner ? "assistant" : "admin",
        aiResult
      );

      await ChatPersister.persistAssistantResponse({
        owner,
        payload,
        isOwner,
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
