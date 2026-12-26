import { withOwnerContext } from "../../../db/client";
import { getGoogleStatusAction } from "../../owner/jadwal/actions/get-google-status.action";
import { getReminderSettingsAction } from "../../owner/jadwal/actions/get-reminder-settings.action";
import { updateScheduleReminderAction } from "../../owner/jadwal/actions/update-schedule-reminder.action";
import { resolveOwnerSalutation } from "./owner-salutation.resolver";
import { formatIndoDateRange } from "./schedule-format.util";
import { ScheduleOwnerConfirmationHandler } from "./schedule-owner-confirmation.handler";
import { ScheduleHallucinationInterceptor } from "./schedule-hallucination.interceptor";
import {
  extractBatchScheduleCandidates,
  stageOwnerBatchScheduleDraft,
} from "./schedule-batch.helper";
import {
  resolveMutationAction,
  resolveScheduleMutationTargets,
} from "./schedule-batch-mutation.helper";
import { inspectRecurringOrLongRangeSchedule } from "./schedule-recurrence-guard.helper";
import {
  replaceScopedPendingScheduleAction,
  type ScheduleDraftScope,
} from "./schedule-draft-scope.helper";
import {
  buildBatchDeleteConfirmReply,
  buildBatchReminderUpdatedReply,
  buildDeleteConfirmReply,
  buildGoogleCalendarMissingReply,
  formatReminderSummaryLine,
} from "./schedule-reply-template.util";
import type { AiScheduleItem } from "../../../adapters/ai/types";
import type { ChannelOwnerResolution } from "./owner-resolver";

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
    aiSchedules?: AiScheduleItem[] | null;
    draftScope?: ScheduleDraftScope;
  }): Promise<{ handled: boolean; replyText: string }> {
    const { owner, aiReply, userMessage, aiSchedule, aiSchedules, draftScope } = params;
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

    const mutationAction = resolveMutationAction(aiSchedule, aiSchedules);
    if (mutationAction === "delete" || mutationAction === "edit_reminder") {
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
          LIMIT 25;
        `;
        const targets = resolveScheduleMutationTargets({
          schedules,
          action: mutationAction,
          aiSchedule,
          aiSchedules,
          userMessage,
        });
        if (targets.length === 0) {
          return {
            handled: true,
            replyText: `Mohon maaf ${salutation}, tidak ditemukan agenda aktif${isGroupScoped ? " dari grup ini" : ""} yang cocok di kalender Anda.`,
          };
        }

        if (mutationAction === "delete") {
          if (targets.length >= 2) {
            await replaceScopedPendingScheduleAction(tx, {
              ownerId: owner.owner_id,
              type: "delete_schedule",
              payload: {
                is_batch: true,
                items: targets.map((t) => ({
                  schedule_id: t.id,
                  title: t.title,
                  start_at: t.start_at,
                  end_at: t.end_at,
                })),
                title: `${targets.length} Agenda (${targets[0]!.title}, dst.)`,
              },
              scope: draftScope,
            });
            return {
              handled: true,
              replyText: buildBatchDeleteConfirmReply({
                salutation,
                items: targets.map((t) => ({
                  title: t.title,
                  startAt: new Date(t.start_at).toISOString(),
                  endAt: new Date(t.end_at).toISOString(),
                })),
                timeZone: tz,
              }),
            };
          }

          const target = targets[0]!;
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

        const firstBatchEdit = Array.isArray(aiSchedules)
          ? aiSchedules.find((s) => s?.action === "edit_reminder")
          : undefined;
        const rawOverride =
          aiSchedule?.reminder_minutes !== undefined
            ? aiSchedule.reminder_minutes
            : firstBatchEdit?.reminder_minutes;
        const nextOverride = rawOverride === undefined ? null : rawOverride;
        const settings = await getReminderSettingsAction(tx, owner.owner_id);
        const isCustom = nextOverride !== null;

        const updatedItems: Array<{ title: string; startAt: string; endAt: string; reminderSummary: string }> = [];
        for (const target of targets) {
          await updateScheduleReminderAction(tx, owner.owner_id, target.id, {
            reminder_minutes_override: nextOverride,
            notify_on_start_override: null,
          });
          const startIso = new Date(target.start_at).toISOString();
          const endIso = new Date(target.end_at).toISOString();
          updatedItems.push({
            title: target.title,
            startAt: startIso,
            endAt: endIso,
            reminderSummary: formatReminderSummaryLine({
              leadMinutes: isCustom ? nextOverride : settings.lead_minutes,
              notifyOnStart: settings.notify_on_start,
              isCustomOverride: isCustom,
              startAtIso: startIso,
            }),
          });
        }

        if (updatedItems.length >= 2) {
          return {
            handled: true,
            replyText: buildBatchReminderUpdatedReply({
              salutation,
              items: updatedItems,
              timeZone: tz,
            }),
          };
        }

        const single = updatedItems[0]!;
        const rangeStr = formatIndoDateRange(single.startAt, single.endAt, tz);
        return {
          handled: true,
          replyText:
            `🔔 *Pengingat Jadwal Diperbarui!*\n\n` +
            `Siap ${salutation}, pengingat agenda berikut telah disesuaikan:\n` +
            `• Acara: ${single.title}\n• Waktu: ${rangeStr}\n• Pengingat Baru: ${single.reminderSummary}`,
        };
      });
    }

    // Mode Majemuk / Multi-Jadwal: tangani daftar >= 2 jadwal/deadline sekaligus dalam 1 konfirmasi
    const batchCandidates = extractBatchScheduleCandidates({
      aiSchedule,
      aiSchedules,
      aiReply,
      userMessage,
      timeZone: owner.owner_timezone || "Asia/Jakarta",
    });
    if (batchCandidates.length >= 2) {
      return await stageOwnerBatchScheduleDraft({
        owner,
        candidates: batchCandidates,
        userMessage,
        draftScope,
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
