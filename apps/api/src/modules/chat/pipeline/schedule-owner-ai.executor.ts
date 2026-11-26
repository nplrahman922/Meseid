import { withOwnerContext } from "../../../db/client";
import { getGoogleStatusAction } from "../../owner/jadwal/actions/get-google-status.action";
import { getReminderSettingsAction } from "../../owner/jadwal/actions/get-reminder-settings.action";
import { updateScheduleReminderAction } from "../../owner/jadwal/actions/update-schedule-reminder.action";
import { resolveOwnerSalutation } from "./owner-salutation.resolver";
import { formatIndoDateRange } from "./schedule-format.util";
import { ScheduleOwnerConfirmationHandler } from "./schedule-owner-confirmation.handler";
import { ScheduleHallucinationInterceptor } from "./schedule-hallucination.interceptor";
import { inspectRecurringOrLongRangeSchedule } from "./schedule-recurrence-guard.helper";
import {
  replaceScopedPendingScheduleAction,
  type ScheduleDraftScope,
} from "./schedule-draft-scope.helper";
import {
  buildDeleteConfirmReply,
  buildGoogleCalendarMissingReply,
  formatReminderSummaryLine,
} from "./schedule-reply-template.util";
import type { AiScheduleItem } from "../../../adapters/ai/types";
import type { ChannelOwnerResolution } from "./owner-resolver";

function matchScheduleByTitle<T extends { title: string }>(schedules: T[], query?: string): T | null {
  if (schedules.length === 0) return null;
  const clean = (query || "").trim().toLowerCase();
  if (!clean) return schedules[0]!;
  const exact = schedules.find((s) => s.title.toLowerCase() === clean);
  if (exact) return exact;
  const partial = schedules.find(
    (s) => s.title.toLowerCase().includes(clean) || clean.includes(s.title.toLowerCase())
  );
  return partial || schedules[0]!;
}

function resolveScopedSalutation(
  owner: ChannelOwnerResolution,
  draftScope?: ScheduleDraftScope
): string {
  if (draftScope?.isGroup && !draftScope.isVerifiedOwnerSender && draftScope.senderName?.trim()) {
    return draftScope.senderName.trim();
  }
  return resolveOwnerSalutation({
    assistantPersonaPrompt: owner.assistant_persona_prompt,
    ownerName: owner.owner_name,
    senderName: draftScope?.senderName,
  });
}

/**
 * Mengeksekusi aksi jadwal Owner hasil ekstraksi LLM-First (confirm/cancel/delete/edit_reminder/create)
 * secara deterministik terhadap PostgreSQL dan Google Calendar.
 */
export class ScheduleOwnerAiExecutor {
  static async execute(params: {
    owner: ChannelOwnerResolution;
    aiReply: string;
    userMessage: string;
    aiSchedule?: AiScheduleItem | null;
    draftScope?: ScheduleDraftScope;
  }): Promise<{ handled: boolean; replyText: string }> {
    const { owner, aiReply, userMessage, aiSchedule, draftScope } = params;
    const action = aiSchedule?.action;

    if (action === "confirm_pending" || action === "cancel_pending") {
      if (action === "confirm_pending") {
        const salutation = resolveScopedSalutation(owner, draftScope);
        const recurrenceGuard = inspectRecurringOrLongRangeSchedule({
          userMessage,
          salutation,
          isCustomerMode: false,
        });
        if (recurrenceGuard.blocked && recurrenceGuard.replyText) {
          await ScheduleOwnerConfirmationHandler.processPendingDecision(
            owner,
            "cancel",
            draftScope
          );
          return { handled: true, replyText: recurrenceGuard.replyText };
        }
      }
      const res = await ScheduleOwnerConfirmationHandler.processPendingDecision(
        owner,
        action === "confirm_pending" ? "confirm" : "cancel",
        draftScope
      );
      if (res.handled && res.replyText) {
        return { handled: true, replyText: res.replyText };
      }
    }

    if (action === "delete" || action === "edit_reminder") {
      const tz = owner.owner_timezone || "Asia/Jakarta";
      const salutation = resolveScopedSalutation(owner, draftScope);

      return await withOwnerContext(owner.owner_id, owner.user_id, async (tx) => {
        const googleStatus = await getGoogleStatusAction(tx, owner.owner_id);
        if (!googleStatus.connected || !googleStatus.hasCalendarScope) {
          return { handled: true, replyText: buildGoogleCalendarMissingReply(salutation) };
        }

        const isGroupScoped = Boolean(draftScope?.isGroup && draftScope.chatId?.trim());
        const schedules = await tx<{ id: string; title: string; start_at: Date; end_at: Date }[]>`
          SELECT id, title, start_at, end_at
          FROM schedules
          WHERE owner_id = ${owner.owner_id}
            AND status = 'confirmed'
            AND end_at >= now()
            ${isGroupScoped ? tx`AND origin_chat_id = ${draftScope!.chatId!.trim()}` : tx``}
          ORDER BY start_at ASC
          LIMIT 10;
        `;
        const targetQuery = aiSchedule?.target_title || aiSchedule?.title || "";
        const target = matchScheduleByTitle(schedules, targetQuery);
        if (!target) {
          return {
            handled: true,
            replyText: `Mohon maaf ${salutation}, tidak ditemukan agenda aktif${isGroupScoped ? " dari grup ini" : ""} yang cocok di kalender Anda.`,
          };
        }

        if (action === "delete") {
          await replaceScopedPendingScheduleAction(tx, {
            ownerId: owner.owner_id,
            type: "delete_schedule",
            payload: {
              schedule_id: target.id,
              title: target.title,
              start_at: target.start_at,
              end_at: target.end_at,
            },
            scope: draftScope,
          });
          return {
            handled: true,
            replyText: buildDeleteConfirmReply({
              salutation,
              title: target.title,
              startAt: new Date(target.start_at).toISOString(),
              endAt: new Date(target.end_at).toISOString(),
              timeZone: tz,
            }),
          };
        }

        const nextOverride =
          aiSchedule?.reminder_minutes === undefined ? null : aiSchedule.reminder_minutes;
        await updateScheduleReminderAction(tx, owner.owner_id, target.id, {
          reminder_minutes_override: nextOverride,
          notify_on_start_override: null,
        });
        const settings = await getReminderSettingsAction(tx, owner.owner_id);
        const isCustom = nextOverride !== null;
        const summary = formatReminderSummaryLine({
          leadMinutes: isCustom ? nextOverride : settings.lead_minutes,
          notifyOnStart: settings.notify_on_start,
          isCustomOverride: isCustom,
          startAtIso: new Date(target.start_at).toISOString(),
        });
        const rangeStr = formatIndoDateRange(
          new Date(target.start_at).toISOString(),
          new Date(target.end_at).toISOString(),
          tz
        );
        return {
          handled: true,
          replyText:
            `🔔 *Pengingat Jadwal Diperbarui!*\n\n` +
            `Siap ${salutation}, pengingat agenda berikut telah disesuaikan:\n` +
            `• Acara: ${target.title}\n• Waktu: ${rangeStr}\n• Pengingat Baru: ${summary}`,
        };
      });
    }

    const intercepted = await ScheduleHallucinationInterceptor.handle(
      owner,
      aiReply,
      userMessage,
      aiSchedule,
      draftScope
    );
    return { handled: intercepted.intercepted, replyText: intercepted.replyText };
  }
}
