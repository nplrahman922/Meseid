import { withOwnerContext } from "../../../db/client";
import { getGoogleStatusAction } from "../../owner/jadwal/actions/get-google-status.action";
import { checkScheduleAvailabilityAction } from "../../owner/jadwal/actions/check-schedule-availability.action";
import { getReminderSettingsAction } from "../../owner/jadwal/actions/get-reminder-settings.action";
import { ScheduleTimeParser } from "./schedule-time.parser";
import { ScheduleReminderParser } from "./schedule-reminder.parser";
import { parseExplicitDurationMinutes } from "./schedule-duration.parser";
import { inspectRecurringOrLongRangeSchedule } from "./schedule-recurrence-guard.helper";
import { resolveOwnerSalutation } from "./owner-salutation.resolver";
import {
  replaceScopedPendingScheduleAction,
  type ScheduleDraftScope,
} from "./schedule-draft-scope.helper";
import {
  detectAiScheduleHallucinationText,
  extractScheduleFromAiProse,
} from "./schedule-draft-prose.parser";
import {
  buildDraftScheduleReply,
  buildGoogleCalendarMissingReply,
  formatReminderSummaryLine,
} from "./schedule-reply-template.util";
import { createModuleLogger } from "../../../logs";
import type { AiScheduleItem } from "../../../adapters/ai/types";
import type { ChannelOwnerResolution } from "./owner-resolver";

const interceptorLogger = createModuleLogger("schedule-hallucination-interceptor");

export interface InterceptedScheduleCandidate {
  title: string;
  startAt: string;
  endAt: string;
}

export interface HallucinationCheckResult {
  hasHallucination: boolean;
  sanitizedReply: string;
  candidate?: InterceptedScheduleCandidate;
}

export function reconcileScheduleCandidate(params: {
  proseCandidate?: InterceptedScheduleCandidate;
  hasHallucination?: boolean;
  aiSchedule?: AiScheduleItem | null;
  userMessage: string;
  timeZone?: string;
  referenceDate?: Date;
}): InterceptedScheduleCandidate | undefined {
  const {
    proseCandidate,
    hasHallucination = false,
    aiSchedule,
    userMessage,
    timeZone = "Asia/Jakarta",
    referenceDate = new Date(),
  } = params;
  const userParsed = ScheduleTimeParser.parseDateTimeRange(userMessage, referenceDate, timeZone);
  const explicitDurationOnly = parseExplicitDurationMinutes(userMessage);

  let aiCandidate: InterceptedScheduleCandidate | undefined;
  if (aiSchedule?.action === "create" && aiSchedule.start_at && aiSchedule.title) {
    const startDate = new Date(aiSchedule.start_at);
    const parsedEnd = aiSchedule.end_at ? new Date(aiSchedule.end_at) : null;
    const endDate =
      parsedEnd && !Number.isNaN(parsedEnd.getTime()) && parsedEnd > startDate
        ? parsedEnd
        : new Date(startDate.getTime() + 60 * 60_000);
    if (!Number.isNaN(startDate.getTime()) && !Number.isNaN(endDate.getTime()) && endDate > startDate) {
      aiCandidate = {
        title: aiSchedule.title,
        startAt: startDate.toISOString(),
        endAt: endDate.toISOString(),
      };
    }
  }

  const chosen =
    aiCandidate ||
    proseCandidate ||
    (hasHallucination && userParsed
      ? {
          title: userParsed.extractedTitle || "Agenda Usaha",
          startAt: userParsed.startAt,
          endAt: userParsed.endAt,
        }
      : undefined);

  if (!chosen) return undefined;

  // Jika LLM atau prose jatuh ke default 60 menit padahal user menyebut rentang/durasi eksplisit, koreksi endAt
  const chosenStartMs = new Date(chosen.startAt).getTime();
  const chosenEndMs = new Date(chosen.endAt).getTime();
  const chosenDurMin = Math.round((chosenEndMs - chosenStartMs) / 60_000);

  if (userParsed?.hasExplicitDurationOrRange && userParsed.durationMinutes && chosenDurMin === 60 && userParsed.durationMinutes !== 60) {
    return {
      ...chosen,
      endAt: new Date(chosenStartMs + userParsed.durationMinutes * 60_000).toISOString(),
    };
  }
  if (!userParsed && explicitDurationOnly !== null && chosenDurMin === 60 && explicitDurationOnly !== 60) {
    return {
      ...chosen,
      endAt: new Date(chosenStartMs + explicitDurationOnly * 60_000).toISOString(),
    };
  }
  // Jika proseCandidate punya durasi eksplisit > atau != 60 (dari draf LLM) sementara aiCandidate terkunci 60m, hormati proseCandidate
  if (aiCandidate && proseCandidate) {
    const proseDurMin = Math.round(
      (new Date(proseCandidate.endAt).getTime() - new Date(proseCandidate.startAt).getTime()) / 60_000
    );
    if (chosenDurMin === 60 && proseDurMin !== 60 && proseDurMin > 0) {
      return {
        ...chosen,
        endAt: new Date(chosenStartMs + proseDurMin * 60_000).toISOString(),
      };
    }
  }

  return chosen;
}

export class ScheduleHallucinationInterceptor {
  /**
   * Menganalisis dan mengekstrak kandidat jadwal dari teks balasan AI yang berhalusinasi.
   */
  static inspectAndRecover(
    aiReply: string,
    userMessage: string,
    timeZone = "Asia/Jakarta"
  ): HallucinationCheckResult {
    const jsonMatch =
      aiReply.match(/```(?:json)?\s*(\{[\s\S]*?"schedule"[\s\S]*?\})\s*```/i) ||
      aiReply.match(/(\{[\s\S]*?"schedule"\s*:\s*\[[\s\S]*?\]\s*\})/i);

    const textSignals = detectAiScheduleHallucinationText(aiReply);
    const hasClaim = textSignals.hasFakeSyncClaim || textSignals.hasDraftPrompt;

    if (!jsonMatch && !hasClaim) {
      return { hasHallucination: false, sanitizedReply: aiReply };
    }

    interceptorLogger.warn("Terdeteksi halusinasi jadwal pada balasan AI, memulai interceptor", {
      hasJson: Boolean(jsonMatch),
      hasFakeSyncClaim: textSignals.hasFakeSyncClaim,
      hasDraftPrompt: textSignals.hasDraftPrompt,
    });

    let candidate: InterceptedScheduleCandidate | undefined;

    if (jsonMatch && jsonMatch[1]) {
      try {
        const parsed = JSON.parse(jsonMatch[1]);
        const list = Array.isArray(parsed.schedule) ? parsed.schedule : [parsed];
        const lastItem = list[list.length - 1];
        if (lastItem) {
          const rawText = `${lastItem.date || ""} ${lastItem.time || ""} ${lastItem.purpose || lastItem.title || ""}`;
          const timeRange = ScheduleTimeParser.parseDateTimeRange(rawText, new Date(), timeZone);
          if (timeRange) {
            candidate = {
              title: lastItem.purpose || lastItem.title || timeRange.extractedTitle || "Agenda Usaha",
              startAt: timeRange.startAt,
              endAt: timeRange.endAt,
            };
          }
        }
      } catch (err: any) {
        interceptorLogger.warn("Gagal parse blok JSON halusinasi AI:", { error: err.message });
      }
    }

    if (!candidate) {
      const proseCandidate = extractScheduleFromAiProse(aiReply, userMessage, timeZone);
      if (proseCandidate) {
        candidate = proseCandidate;
      }
    }

    const sanitizedReply = aiReply
      .replace(/```(?:json)?\s*\{[\s\S]*?"schedule"[\s\S]*?\}\s*```/gi, "")
      .replace(/\{[\s\S]*?"schedule"\s*:\s*\[[\s\S]*?\]\s*\}/gi, "")
      .trim();

    return { hasHallucination: true, sanitizedReply, candidate };
  }

  /**
   * Menangani intervensi database dan konfirmasi jika balasan AI berhalusinasi.
   */
  static async handle(
    owner: ChannelOwnerResolution,
    aiReply: string,
    userMessage: string,
    aiSchedule?: AiScheduleItem | null,
    draftScope?: ScheduleDraftScope
  ): Promise<{ intercepted: boolean; replyText: string }> {
    const tz = owner.owner_timezone || "Asia/Jakarta";
    const salutation =
      draftScope?.isGroup && !draftScope.isVerifiedOwnerSender && draftScope.senderName?.trim()
        ? draftScope.senderName.trim()
        : resolveOwnerSalutation({
            assistantPersonaPrompt: owner.assistant_persona_prompt,
            ownerName: owner.owner_name,
            senderName: draftScope?.senderName,
          });
    const check = this.inspectAndRecover(aiReply, userMessage, tz);

    const candidate = reconcileScheduleCandidate({
      proseCandidate: check.candidate,
      hasHallucination: check.hasHallucination,
      aiSchedule,
      userMessage,
      timeZone: tz,
    });

    if (check.hasHallucination || candidate || aiSchedule?.action === "create") {
      const recurrenceGuard = inspectRecurringOrLongRangeSchedule({
        userMessage,
        startAt: candidate?.startAt,
        endAt: candidate?.endAt,
        salutation,
        isCustomerMode: false,
      });
      if (recurrenceGuard.blocked && recurrenceGuard.replyText) {
        return { intercepted: true, replyText: recurrenceGuard.replyText };
      }
    }

    if (!check.hasHallucination && !candidate) {
      return { intercepted: false, replyText: aiReply };
    }

    return await withOwnerContext(owner.owner_id, owner.user_id, async (tx) => {
      const googleStatus = await getGoogleStatusAction(tx, owner.owner_id);
      if (!googleStatus.connected || !googleStatus.hasCalendarScope) {
        return {
          intercepted: true,
          replyText: buildGoogleCalendarMissingReply(salutation),
        };
      }

      if (candidate) {
        const viewerGroupChatId =
          draftScope?.isGroup && draftScope.chatId?.trim() ? draftScope.chatId.trim() : null;
        const avail = await checkScheduleAvailabilityAction(
          tx,
          owner.owner_id,
          candidate.startAt,
          candidate.endAt,
          viewerGroupChatId ? { viewerGroupChatId } : undefined
        );

        if (!avail.available) {
          return {
            intercepted: true,
            replyText: `⚠️ *Peringatan Jadwal Bentrok*\n\nMohon maaf ${salutation}, slot waktu tersebut bertabrakan dengan *${avail.conflictTitle || "agenda lain"}* di kalender usaha Anda. Silakan pilih jam atau hari lain ya.`,
          };
        }

        const remFromText = ScheduleReminderParser.parseFromCreateText(userMessage);
        const aiLeads = Array.isArray(aiSchedule?.reminder_minutes) ? aiSchedule.reminder_minutes : null;
        const isCustom =
          (remFromText.hasExplicitReminder && !remFromText.isResetToDefault) ||
          (aiLeads !== null && aiLeads.length > 0);
        const overrideLeads =
          remFromText.hasExplicitReminder && !remFromText.isResetToDefault
            ? remFromText.leadMinutes ?? []
            : aiLeads;

        await replaceScopedPendingScheduleAction(tx, {
          ownerId: owner.owner_id,
          type: "create_schedule",
          payload: {
            title: candidate.title,
            start_at: candidate.startAt,
            end_at: candidate.endAt,
            source: "chat",
            reminder_minutes_override: isCustom ? overrideLeads : null,
            notify_on_start_override: null,
          },
          scope: draftScope,
        });

        const settings = await getReminderSettingsAction(tx, owner.owner_id);
        const reminderSummary = formatReminderSummaryLine({
          leadMinutes: isCustom ? overrideLeads ?? [] : settings.lead_minutes,
          notifyOnStart: settings.notify_on_start,
          isCustomOverride: isCustom,
          startAtIso: candidate.startAt,
        });

        return {
          intercepted: true,
          replyText: buildDraftScheduleReply({
            salutation,
            title: candidate.title,
            startAt: candidate.startAt,
            endAt: candidate.endAt,
            timeZone: tz,
            reminderSummary,
          }),
        };
      }

      const looksLikeScheduleLeak =
        detectAiScheduleHallucinationText(aiReply).hasFakeSyncClaim ||
        detectAiScheduleHallucinationText(aiReply).hasDraftPrompt;

      return {
        intercepted: true,
        replyText: looksLikeScheduleLeak
          ? `⚠️ *Jadwal Belum Tersimpan*\n\nMohon maaf ${salutation}, detail waktu jadwal tersebut belum lengkap untuk disimpan ke sistem dan Google Calendar. Silakan kirim ulang judul acara beserta tanggal & jam jelasnya (misal: *'Jadwalkan Rapat Evaluasi besok jam 14.00'*).`
          : check.sanitizedReply || `Siap ${salutation}! Ada rincian waktu dan tujuan agenda yang ingin ditambahkan?`,
      };
    });
  }
}
