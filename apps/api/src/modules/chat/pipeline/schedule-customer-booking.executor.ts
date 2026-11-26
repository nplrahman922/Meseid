import { withSystemContext, type Tx } from "../../../db/client";
import { checkScheduleAvailabilityAction } from "../../owner/jadwal/actions/check-schedule-availability.action";
import { findAvailableSlotsAction } from "../../owner/jadwal/actions/find-available-slots.action";
import { normalizeCustomerBookingConfig } from "../../owner/jadwal/actions/get-booking-settings.action";
import type { AiScheduleItem } from "../../../adapters/ai/types";
import type { InboundMessageInput } from "../chat.schema";
import type { ChannelOwnerResolution } from "./owner-resolver";
import { ScheduleTimeParser } from "./schedule-time.parser";
import { extractScheduleFromAiProse } from "./schedule-draft-prose.parser";
import { reconcileScheduleCandidate } from "./schedule-hallucination.interceptor";
import { inspectRecurringOrLongRangeSchedule } from "./schedule-recurrence-guard.helper";
import { ScheduleCustomerBookingHandler } from "./schedule-customer-booking.handler";
import {
  findScopedCustomerBookingDraft,
  markCustomerBookingDraftStatus,
  parseCustomerBookingDraftPayload,
  replaceScopedCustomerBookingDraft,
} from "./booking-draft-scope.helper";
import {
  formatBookingConflictReply,
  formatBookingDraftCancelledReply,
  formatBookingDraftConfirmReply,
  formatBookingGuardReply,
  localizeBookingReplyText,
  resolveTargetBookingLanguage,
} from "./booking-reply-formatter.util";

import {
  BOOKING_INTENT_RE,
  buildCustomerDraftScope,
  collectRecentCustomerContext,
  isCancellationReply,
  isPlainAffirmativeDecision,
  sanitizeBookingServiceName,
} from "./booking-executor-helpers.util";

export interface CustomerBookingExecutorParams {
  owner: ChannelOwnerResolution;
  payload: InboundMessageInput;
  userMessage: string;
  aiReply: string;
  aiSchedule?: AiScheduleItem | null;
  recentTurns?: Array<{ role: string; content: string }>;
  isGroup?: boolean;
  responseLanguage?: string;
  effectiveModel?: string;
  deps?: {
    txRunner?: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
    availabilityChecker?: typeof checkScheduleAvailabilityAction;
    slotFinder?: typeof findAvailableSlotsAction;
    notifyOwner?: NonNullable<Parameters<typeof ScheduleCustomerBookingHandler.persistConfirmedBooking>[0]["deps"]>["notifyOwner"];
  };
}

/**
 * Orkestrator booking pelanggan mode `admin` dengan konfirmasi 2-langkah (`pending_actions`),
 * fast-path konfirmasi pra-LLM, hybrid extractor fallback, serta menghormati saklar ON/OFF UI.
 */
export class ScheduleCustomerBookingExecutor {
  /**
   * Fast-path pra-LLM saat pelanggan menjawab "Ya" / "Batal" atas draf booking aktif:
   * langsung mencatat ke tabel `bookings` & memberi tahu owner tanpa memicu LLM/Guardrail ulang.
   */
  static async tryProcessPendingFastPath(params: {
    owner: ChannelOwnerResolution;
    payload: InboundMessageInput;
    userMessage: string;
    isGroup?: boolean;
    responseLanguage?: string;
    effectiveModel?: string;
    deps?: CustomerBookingExecutorParams["deps"];
  }): Promise<{ handled: boolean; replyText?: string }> {
    const { owner, payload, userMessage, isGroup, responseLanguage, effectiveModel, deps } = params;
    const bookingCfg = normalizeCustomerBookingConfig(owner.customer_booking_config);
    if (!bookingCfg.enabled) {
      return { handled: false };
    }

    const tz = owner.owner_timezone || "Asia/Jakarta";
    const isCancel = isCancellationReply(userMessage);
    const isConfirm = isPlainAffirmativeDecision(userMessage, tz);
    if (!isCancel && !isConfirm) {
      return { handled: false };
    }

    const runTx = deps?.txRunner || withSystemContext;
    const customerName = payload.sender_name?.trim() || payload.sender_id || "Kakak";
    const draftScope = buildCustomerDraftScope(payload, customerName, isGroup);
    const existingDraft = await runTx((tx) =>
      findScopedCustomerBookingDraft(tx, owner.owner_id, draftScope)
    );
    if (!existingDraft) {
      return { handled: false };
    }

    const fastLang = resolveTargetBookingLanguage({ responseLanguage, userMessage });
    return await this.processPendingDecision({
      owner,
      payload,
      existingDraft,
      decision: isCancel ? "cancel" : "confirm",
      userMessage,
      aiReply: "",
      customerName,
      fastLang,
      bookingCfg,
      responseLanguage,
      effectiveModel,
      deps,
    });
  }

  private static async processPendingDecision(params: {
    owner: ChannelOwnerResolution;
    payload: InboundMessageInput;
    existingDraft: { id: string; payload: any };
    decision: "confirm" | "cancel";
    userMessage: string;
    aiReply: string;
    customerName: string;
    fastLang: ReturnType<typeof resolveTargetBookingLanguage>;
    bookingCfg: ReturnType<typeof normalizeCustomerBookingConfig>;
    responseLanguage?: string;
    effectiveModel?: string;
    deps?: CustomerBookingExecutorParams["deps"];
  }): Promise<{ handled: boolean; replyText?: string }> {
    const {
      owner,
      payload,
      existingDraft,
      decision,
      userMessage,
      aiReply,
      customerName,
      fastLang,
      bookingCfg,
      responseLanguage,
      effectiveModel,
      deps,
    } = params;
    const runTx = deps?.txRunner || withSystemContext;
    const draftPayload = parseCustomerBookingDraftPayload(existingDraft.payload);

    if (decision === "cancel") {
      await runTx((tx) => markCustomerBookingDraftStatus(tx, existingDraft.id, "cancelled"));
      const baseReply = formatBookingDraftCancelledReply({ lang: fastLang, customerName });
      const replyText = await localizeBookingReplyText({
        baseReply,
        fastLang,
        requiredSection: "draft_cancelled",
        responseLanguage,
        userMessage,
        aiReply,
        modelId: effectiveModel,
      });
      return { handled: true, replyText };
    }

    const recurrenceGuard = inspectRecurringOrLongRangeSchedule({
      userMessage,
      startAt: draftPayload.start_at,
      endAt: draftPayload.end_at,
      salutation: customerName,
      isCustomerMode: true,
    });
    if (recurrenceGuard.blocked && recurrenceGuard.replyText) {
      await runTx((tx) => markCustomerBookingDraftStatus(tx, existingDraft.id, "cancelled"));
      return { handled: true, replyText: recurrenceGuard.replyText };
    }

    const startAt = String(draftPayload.start_at || "");
    const endAt = String(draftPayload.end_at || "");
    const durationMinutes = Math.max(
      15,
      Math.round((new Date(endAt).getTime() - new Date(startAt).getTime()) / 60_000)
    );
    const serviceName =
      sanitizeBookingServiceName(String(draftPayload.service_name || "")) || "Konsultasi / Janji Temu";

    const persistRes = await ScheduleCustomerBookingHandler.persistConfirmedBooking({
      owner,
      payload,
      userMessage: String(draftPayload.raw_message || userMessage),
      startAt,
      endAt,
      durationMinutes,
      serviceName,
      bookingCfg,
      deps: {
        txRunner: deps?.txRunner,
        availabilityChecker: deps?.availabilityChecker,
        slotFinder: deps?.slotFinder,
        notifyOwner: deps?.notifyOwner,
        responseLanguage,
        effectiveModel,
      },
    });
    await runTx((tx) => markCustomerBookingDraftStatus(tx, existingDraft.id, "confirmed"));
    return persistRes;
  }

  static async execute(
    params: CustomerBookingExecutorParams
  ): Promise<{ handled: boolean; replyText?: string }> {
    const {
      owner,
      payload,
      userMessage,
      aiReply,
      aiSchedule,
      recentTurns,
      isGroup,
      responseLanguage,
      effectiveModel,
      deps,
    } = params;
    const bookingCfg = normalizeCustomerBookingConfig(owner.customer_booking_config);
    const tz = owner.owner_timezone || "Asia/Jakarta";
    const customerName = payload.sender_name?.trim() || payload.sender_id || "Kakak";
    const fastLang = resolveTargetBookingLanguage({ responseLanguage, userMessage, aiReply });

    // Saklar OFF dari UI: jangan pernah membaca/menyimpan pending draft atau menginterupsi chat biasa
    if (!bookingCfg.enabled) {
      if (aiSchedule?.action === "create") {
        const replyText = await localizeBookingReplyText({
          baseReply: formatBookingGuardReply(fastLang, false),
          fastLang,
          responseLanguage,
          userMessage,
          aiReply,
          modelId: effectiveModel,
        });
        return { handled: true, replyText };
      }
      return { handled: false };
    }

    const runTx = deps?.txRunner || withSystemContext;
    const checkAvailability = deps?.availabilityChecker || checkScheduleAvailabilityAction;
    const findSlots = deps?.slotFinder || findAvailableSlotsAction;
    const draftScope = buildCustomerDraftScope(payload, customerName, isGroup);

    const existingDraft = await runTx((tx) =>
      findScopedCustomerBookingDraft(tx, owner.owner_id, draftScope)
    );

    // 1. Jika ada draf menunggu konfirmasi pelanggan ("Ya" / "Batal" / ubah jam)
    if (existingDraft) {
      const wantsCancel = aiSchedule?.action === "cancel_pending" || isCancellationReply(userMessage);
      const wantsConfirm = aiSchedule?.action === "confirm_pending" || isPlainAffirmativeDecision(userMessage, tz);

      if (wantsCancel || wantsConfirm) {
        return await this.processPendingDecision({
          owner,
          payload,
          existingDraft,
          decision: wantsCancel ? "cancel" : "confirm",
          userMessage,
          aiReply,
          customerName,
          fastLang,
          bookingCfg,
          responseLanguage,
          effectiveModel,
          deps,
        });
      }
    }

    // 2. Ekstraksi kandidat booking (Hybrid: JSON AI + Prosa AI + Parser Teks / Konteks Turn Terakhir)
    const combinedContext = collectRecentCustomerContext(userMessage, recentTurns);
    const hasCurrentDateOrTime = Boolean(ScheduleTimeParser.parseDateTimeRange(userMessage, new Date(), tz));
    const hasBookingIntent =
      aiSchedule?.action === "create" ||
      BOOKING_INTENT_RE.test(userMessage) ||
      (hasCurrentDateOrTime && BOOKING_INTENT_RE.test(combinedContext));

    if (!hasBookingIntent) {
      return { handled: false };
    }

    const proseCandidate = extractScheduleFromAiProse(aiReply, userMessage, tz) ?? undefined;
    let candidate = reconcileScheduleCandidate({
      proseCandidate,
      aiSchedule,
      userMessage,
      timeZone: tz,
    });

    if (!candidate && hasBookingIntent && combinedContext !== userMessage) {
      candidate = reconcileScheduleCandidate({
        proseCandidate,
        aiSchedule,
        userMessage: combinedContext,
        timeZone: tz,
      });
    }

    const recurrenceGuard = inspectRecurringOrLongRangeSchedule({
      userMessage,
      startAt: candidate?.startAt,
      endAt: candidate?.endAt,
      salutation: customerName,
      isCustomerMode: true,
    });
    if (recurrenceGuard.blocked && recurrenceGuard.replyText) {
      return { handled: true, replyText: recurrenceGuard.replyText };
    }

    if (!candidate) {
      return { handled: false };
    }

    const durationMinutes = Math.max(
      15,
      Math.round((new Date(candidate.endAt).getTime() - new Date(candidate.startAt).getTime()) / 60_000)
    );
    const serviceName =
      sanitizeBookingServiceName(aiSchedule?.title) ||
      sanitizeBookingServiceName(candidate.title) ||
      "Konsultasi / Janji Temu";

    const draftOutcome = await runTx(async (tx) => {
      const avail = await checkAvailability(tx, owner.owner_id, candidate!.startAt, candidate!.endAt);
      if (!avail.available) {
        const slots = await findSlots(
          tx,
          owner.owner_id,
          new Date(candidate!.startAt),
          durationMinutes,
          3,
          tz
        );
        return {
          conflict: true as const,
          factIsoDates: slots.flatMap((s) => [s.startAt, s.endAt]),
          baseReplyText: formatBookingConflictReply({ lang: fastLang, slots, timeZone: tz }),
        };
      }

      await replaceScopedCustomerBookingDraft(tx, {
        ownerId: owner.owner_id,
        payload: {
          service_name: serviceName,
          start_at: candidate!.startAt,
          end_at: candidate!.endAt,
          raw_message: userMessage,
        },
        scope: draftScope,
      });

      return {
        conflict: false as const,
        factIsoDates: [candidate!.startAt, candidate!.endAt],
        baseReplyText: formatBookingDraftConfirmReply({
          lang: fastLang,
          customerName,
          serviceName,
          startAt: candidate!.startAt,
          endAt: candidate!.endAt,
          timeZone: tz,
        }),
      };
    });

    const replyText = await localizeBookingReplyText({
      baseReply: draftOutcome.baseReplyText,
      fastLang,
      requiredSection: draftOutcome.conflict ? "conflict" : "draft_confirm",
      responseLanguage,
      userMessage,
      aiReply,
      modelId: effectiveModel,
      factIsoDates: draftOutcome.factIsoDates,
      timeZone: tz,
    });
    return { handled: true, replyText };
  }
}
