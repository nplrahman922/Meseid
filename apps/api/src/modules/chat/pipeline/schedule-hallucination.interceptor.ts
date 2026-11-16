import { withOwnerContext } from "../../../db/client";
import { getGoogleStatusAction } from "../../owner/jadwal/actions/get-google-status.action";
import { checkScheduleAvailabilityAction } from "../../owner/jadwal/actions/check-schedule-availability.action";
import { getReminderSettingsAction } from "../../owner/jadwal/actions/get-reminder-settings.action";
import { ScheduleTimeParser } from "./schedule-time.parser";
import { ScheduleReminderParser } from "./schedule-reminder.parser";
import { resolveOwnerSalutation } from "./owner-salutation.resolver";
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
    aiSchedule?: AiScheduleItem | null
  ): Promise<{ intercepted: boolean; replyText: string }> {
    const tz = owner.owner_timezone || "Asia/Jakarta";
    const salutation = resolveOwnerSalutation({
      assistantPersonaPrompt: owner.assistant_persona_prompt,
      ownerName: owner.owner_name,
    });
    const check = this.inspectAndRecover(aiReply, userMessage, tz);

    let candidate = check.candidate;
    if (!candidate && aiSchedule?.action === "create" && aiSchedule.start_at && aiSchedule.title) {
      const startDate = new Date(aiSchedule.start_at);
      const endDate = aiSchedule.end_at ? new Date(aiSchedule.end_at) : new Date(startDate.getTime() + 60 * 60_000);
      if (!Number.isNaN(startDate.getTime()) && !Number.isNaN(endDate.getTime()) && endDate > startDate) {
        candidate = {
          title: aiSchedule.title,
          startAt: startDate.toISOString(),
          endAt: endDate.toISOString(),
        };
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
        const avail = await checkScheduleAvailabilityAction(
          tx,
          owner.owner_id,
          candidate.startAt,
          candidate.endAt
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

        await tx`
          INSERT INTO pending_actions (owner_id, type, payload, status, expires_at)
          VALUES (
            ${owner.owner_id},
            'create_schedule',
            ${JSON.stringify({
              title: candidate.title,
              start_at: candidate.startAt,
              end_at: candidate.endAt,
              source: "chat",
              reminder_minutes_override: isCustom ? overrideLeads : null,
              notify_on_start_override: null,
            })},
            'pending',
            now() + interval '15 minutes'
          );
        `;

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
