import { withSystemContext, type Tx } from "../../../db/client";
import { checkScheduleAvailabilityAction } from "../../owner/jadwal/actions/check-schedule-availability.action";
import { findAvailableSlotsAction } from "../../owner/jadwal/actions/find-available-slots.action";
import { normalizeCustomerBookingConfig } from "../../owner/jadwal/actions/get-booking-settings.action";
import type { AiScheduleItem } from "../../../adapters/ai/types";
import { BookingOwnerNotifier } from "./booking-owner-notifier";
import {
  formatBookingConflictReply,
  formatBookingPendingReply,
  localizeBookingReplyText,
  resolveTargetBookingLanguage,
} from "./booking-reply-formatter.util";
import type { translateBookingReplyAction } from "./booking-reply-translator.action";
import type { InboundMessageInput } from "../chat.schema";
import type { ChannelOwnerResolution } from "./owner-resolver";
import { parseExplicitDurationMinutes } from "./schedule-duration.parser";
import { ScheduleTimeParser } from "./schedule-time.parser";

export interface CustomerBookingHandlerDeps {
  txRunner?: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  availabilityChecker?: typeof checkScheduleAvailabilityAction;
  slotFinder?: typeof findAvailableSlotsAction;
  notifyOwner?: typeof BookingOwnerNotifier.notifyNewBooking;
  responseLanguage?: string;
  effectiveModel?: string;
  replyTranslator?: typeof translateBookingReplyAction;
}

export class ScheduleCustomerBookingHandler {
  /**
   * Menangani permintaan booking pelanggan ketika AI Admin mendeteksi schedule action="create".
   */
  static async handleAiScheduleFallback(
    owner: ChannelOwnerResolution,
    payload: InboundMessageInput,
    userMessage: string,
    aiSchedule?: AiScheduleItem | null,
    deps?: CustomerBookingHandlerDeps
  ): Promise<{ handled: boolean; replyText?: string }> {
    const bookingCfg = normalizeCustomerBookingConfig(owner.customer_booking_config);
    if (!bookingCfg.enabled || aiSchedule?.action !== "create" || !aiSchedule.start_at) {
      return { handled: false };
    }

    const startDate = new Date(aiSchedule.start_at);
    if (Number.isNaN(startDate.getTime())) {
      return { handled: false };
    }

    const tz = owner.owner_timezone || "Asia/Jakarta";
    const userParsed = ScheduleTimeParser.parseDateTimeRange(userMessage, startDate, tz);
    const explicitDurationOnly = parseExplicitDurationMinutes(userMessage);
    const rawEnd = aiSchedule.end_at ? new Date(aiSchedule.end_at) : null;
    let endDate =
      rawEnd && !Number.isNaN(rawEnd.getTime()) && rawEnd > startDate
        ? rawEnd
        : new Date(startDate.getTime() + 60 * 60 * 1000);

    const aiDurMin = Math.round((endDate.getTime() - startDate.getTime()) / 60_000);
    if (aiDurMin === 60) {
      if (userParsed?.hasExplicitDurationOrRange && userParsed.durationMinutes && userParsed.durationMinutes !== 60) {
        endDate = new Date(startDate.getTime() + userParsed.durationMinutes * 60_000);
      } else if (explicitDurationOnly !== null && explicitDurationOnly !== 60) {
        endDate = new Date(startDate.getTime() + explicitDurationOnly * 60_000);
      }
    }

    const durationMinutes = Math.max(15, Math.round((endDate.getTime() - startDate.getTime()) / 60_000));
    const serviceName = aiSchedule.title?.trim() || "Konsultasi / Janji Temu";

    return await this.persistConfirmedBooking({
      owner,
      payload,
      userMessage,
      startAt: startDate.toISOString(),
      endAt: endDate.toISOString(),
      durationMinutes,
      serviceName,
      bookingCfg,
      deps,
    });
  }

  static async persistConfirmedBooking(params: {
    owner: ChannelOwnerResolution;
    payload: InboundMessageInput;
    userMessage: string;
    startAt: string;
    endAt: string;
    durationMinutes: number;
    serviceName: string;
    bookingCfg: ReturnType<typeof normalizeCustomerBookingConfig>;
    deps?: CustomerBookingHandlerDeps;
  }): Promise<{ handled: boolean; replyText: string }> {
    const { owner, payload, userMessage, startAt, endAt, durationMinutes, serviceName, bookingCfg, deps } = params;
    const tz = owner.owner_timezone || "Asia/Jakarta";
    const runTx = deps?.txRunner || withSystemContext;
    const checkAvailability = deps?.availabilityChecker || checkScheduleAvailabilityAction;
    const findSlots = deps?.slotFinder || findAvailableSlotsAction;
    const replyLang = resolveTargetBookingLanguage({
      responseLanguage: deps?.responseLanguage,
      userMessage,
    });

    const txResult = await runTx(async (tx) => {
      const avail = await checkAvailability(tx, owner.owner_id, startAt, endAt);
      if (!avail.available) {
        const slots = await findSlots(tx, owner.owner_id, new Date(startAt), durationMinutes, 3, tz);
        return {
          created: false as const,
          factIsoDates: slots.flatMap((s) => [s.startAt, s.endAt]),
          baseReplyText: formatBookingConflictReply({
            lang: replyLang,
            slots,
            timeZone: tz,
          }),
        };
      }

      const customerName = payload.sender_name || payload.sender_id || "Pelanggan";
      const customerPhone = payload.sender_id || "-";

      await tx`
        INSERT INTO bookings (
          owner_id,
          customer_name,
          customer_phone,
          service_name,
          requested_start_at,
          requested_end_at,
          notes,
          status
        )
        VALUES (
          ${owner.owner_id},
          ${customerName},
          ${customerPhone},
          ${serviceName},
          ${startAt}::timestamptz,
          ${endAt}::timestamptz,
          ${userMessage},
          'pending'
        );
      `;

      return {
        created: true as const,
        factIsoDates: [startAt, endAt],
        bookingPayload: {
          customerName,
          customerPhone,
          serviceName,
          startAt,
          endAt,
          rawMessage: userMessage,
          sourceChannel: payload.channel,
        },
        baseReplyText: formatBookingPendingReply({
          lang: replyLang,
          customerName,
          serviceName,
          startAt,
          endAt,
          timeZone: tz,
        }),
      };
    });

    if (txResult.created) {
      const doNotify = deps?.notifyOwner || BookingOwnerNotifier.notifyNewBooking;
      await doNotify({
        owner,
        booking: txResult.bookingPayload,
        bookingConfig: bookingCfg,
      });
    }

    const replyText = await localizeBookingReplyText({
      baseReply: txResult.baseReplyText,
      fastLang: replyLang,
      responseLanguage: deps?.responseLanguage,
      userMessage,
      modelId: deps?.effectiveModel,
      factIsoDates: txResult.factIsoDates,
      timeZone: tz,
      translatorFn: deps?.replyTranslator,
    });

    return {
      handled: true,
      replyText,
    };
  }
}
