import { withOwnerContext } from "../../../db/client";
import { createScheduleAction } from "../../owner/jadwal/actions/create-schedule.action";
import { deleteScheduleAction } from "../../owner/jadwal/actions/delete-schedule.action";
import { getReminderSettingsAction } from "../../owner/jadwal/actions/get-reminder-settings.action";
import { resolveOwnerSalutation } from "./owner-salutation.resolver";
import {
  extractScheduleOriginFromPayload,
  findScopedPendingScheduleAction,
  type ScheduleDraftScope,
} from "./schedule-draft-scope.helper";
import {
  buildBatchConfirmedScheduleReply,
  buildBatchDeletedScheduleReply,
  buildConfirmedScheduleReply,
  formatReminderSummaryLine,
} from "./schedule-reply-template.util";
import { createModuleLogger } from "../../../logs";
import type { ChannelOwnerResolution } from "./owner-resolver";

const confirmLogger = createModuleLogger("schedule-owner-confirmation");

export class ScheduleOwnerConfirmationHandler {
  /**
   * Mengeksekusi keputusan konfirmasi atau pembatalan draf jadwal pending dari LLM executor.
   */
  static async processPendingDecision(
    owner: ChannelOwnerResolution,
    decision: "confirm" | "cancel",
    draftScope?: ScheduleDraftScope
  ): Promise<{ handled: boolean; replyText?: string }> {
    const salutation =
      draftScope?.isGroup && !draftScope.isVerifiedOwnerSender && draftScope.senderName?.trim()
        ? draftScope.senderName.trim()
        : resolveOwnerSalutation({
            assistantPersonaPrompt: owner.assistant_persona_prompt,
            ownerName: owner.owner_name,
            senderName: draftScope?.senderName,
          });
    const tz = owner.owner_timezone || "Asia/Jakarta";

    return await withOwnerContext(owner.owner_id, owner.user_id, async (tx) => {
      const action = await findScopedPendingScheduleAction(tx, owner.owner_id, draftScope);
      if (!action) {
        return {
          handled: true,
          replyText:
            `⚠️ *Belum Ada Draf Jadwal Aktif*\n\nMohon maaf ${salutation}, tidak ada draf jadwal yang menunggu konfirmasi (atau sudah kedaluwarsa >15 menit).`,
        };
      }
      return await this.executeDecisionInTx(tx, owner, salutation, tz, action, decision);
    });
  }

  private static async executeDecisionInTx(
    tx: any,
    owner: ChannelOwnerResolution,
    salutation: string,
    tz: string,
    action: { id: string; type: string; payload: any },
    decision: "confirm" | "cancel"
  ): Promise<{ handled: boolean; replyText?: string }> {
    if (decision === "cancel") {
      await tx`
        UPDATE pending_actions
        SET status = 'cancelled', updated_at = now()
        WHERE id = ${action.id};
      `;
      return {
        handled: true,
        replyText: `❌ *Aksi Dibatalkan*\n\nBaik ${salutation}, tidak ada perubahan yang dilakukan pada Google Calendar maupun jadwal usaha Anda.`,
      };
    }

    if (action.type === "create_schedule") {
      const payload = typeof action.payload === "string" ? JSON.parse(action.payload) : action.payload;
      const originMeta = extractScheduleOriginFromPayload(payload);

      // Mode Majemuk / Batch (beberapa jadwal sekaligus dalam 1 konfirmasi)
      if (Array.isArray(payload.items) && payload.items.length > 1) {
        const saved: Array<{ title: string; startAt: string; endAt: string; googleSynced: boolean }> = [];
        const failed: Array<{ title: string; reason: string }> = [];

        for (const item of payload.items) {
          try {
            const created = await createScheduleAction(tx, owner.owner_id, {
              title: item.title,
              start_at: item.start_at,
              end_at: item.end_at,
              source: "chat",
              description: item.description,
              reminder_minutes_override: item.reminder_minutes_override ?? null,
              notify_on_start_override: item.notify_on_start_override ?? null,
              origin_channel: originMeta.origin_channel,
              origin_chat_id: originMeta.origin_chat_id,
              origin_chat_type: originMeta.origin_chat_type,
              created_by_sender_id: originMeta.created_by_sender_id,
              created_by_name: originMeta.created_by_name,
            });
            saved.push({
              title: item.title,
              startAt: item.start_at,
              endAt: item.end_at,
              googleSynced: Boolean(created.google_event_id),
            });
          } catch (itemErr: any) {
            confirmLogger.error(`Gagal menyimpan jadwal batch '${item.title}'`, itemErr);
            failed.push({ title: item.title || "Agenda", reason: itemErr.message || "Gagal menyimpan" });
          }
        }

        await tx`
          UPDATE pending_actions
          SET status = ${saved.length > 0 ? "confirmed" : "cancelled"}, updated_at = now()
          WHERE id = ${action.id};
        `;

        if (saved.length === 0) {
          return {
            handled: true,
            replyText: `⚠️ *Gagal Menyimpan Jadwal*: ${failed.map((f) => `${f.title} (${f.reason})`).join("; ")}`,
          };
        }

        const settings = await getReminderSettingsAction(tx, owner.owner_id);
        const firstOverride = payload.items[0]?.reminder_minutes_override;
        const hasCustom = firstOverride !== null && firstOverride !== undefined;
        const reminderSummary = formatReminderSummaryLine({
          leadMinutes: hasCustom ? firstOverride : settings.lead_minutes,
          notifyOnStart: settings.notify_on_start,
          isCustomOverride: hasCustom,
          startAtIso: saved[0].startAt,
        });

        return {
          handled: true,
          replyText: buildBatchConfirmedScheduleReply({
            salutation,
            saved,
            failed,
            timeZone: tz,
            reminderSummary,
          }),
        };
      }

      try {
        const hasCustomOverride =
          payload.reminder_minutes_override !== null && payload.reminder_minutes_override !== undefined;

        const created = await createScheduleAction(tx, owner.owner_id, {
          title: payload.title,
          start_at: payload.start_at,
          end_at: payload.end_at,
          source: "chat",
          description: payload.description,
          reminder_minutes_override: payload.reminder_minutes_override ?? null,
          notify_on_start_override: payload.notify_on_start_override ?? null,
          origin_channel: originMeta.origin_channel,
          origin_chat_id: originMeta.origin_chat_id,
          origin_chat_type: originMeta.origin_chat_type,
          created_by_sender_id: originMeta.created_by_sender_id,
          created_by_name: originMeta.created_by_name,
        });

        await tx`
          UPDATE pending_actions
          SET status = 'confirmed', updated_at = now()
          WHERE id = ${action.id};
        `;

        const settings = await getReminderSettingsAction(tx, owner.owner_id);
        const reminderSummary = formatReminderSummaryLine({
          leadMinutes: hasCustomOverride ? payload.reminder_minutes_override : settings.lead_minutes,
          notifyOnStart:
            payload.notify_on_start_override !== null && payload.notify_on_start_override !== undefined
              ? Boolean(payload.notify_on_start_override)
              : settings.notify_on_start,
          isCustomOverride: hasCustomOverride,
          startAtIso: payload.start_at,
        });

        return {
          handled: true,
          replyText: buildConfirmedScheduleReply({
            salutation,
            title: payload.title,
            startAt: payload.start_at,
            endAt: payload.end_at,
            timeZone: tz,
            reminderSummary,
            googleSynced: Boolean(created.google_event_id),
          }),
        };
      } catch (err: any) {
        confirmLogger.error("Gagal menyimpan jadwal dari konfirmasi owner", err);
        return {
          handled: true,
          replyText: `⚠️ *Gagal Menyimpan Jadwal*: ${err.message}`,
        };
      }
    }

    if (action.type === "delete_schedule") {
      const payload = typeof action.payload === "string" ? JSON.parse(action.payload) : action.payload;

      // Mode Majemuk / Batch Hapus Jadwal
      if (Array.isArray(payload.items) && payload.items.length > 1) {
        const deleted: Array<{ title: string }> = [];
        const failed: Array<{ title: string; reason: string }> = [];

        for (const item of payload.items) {
          try {
            await deleteScheduleAction(tx, owner.owner_id, item.schedule_id);
            deleted.push({ title: item.title || "Agenda" });
          } catch (itemErr: any) {
            confirmLogger.error(`Gagal menghapus jadwal batch '${item.title}'`, itemErr);
            failed.push({ title: item.title || "Agenda", reason: itemErr.message || "Gagal menghapus" });
          }
        }

        await tx`
          UPDATE pending_actions
          SET status = ${deleted.length > 0 ? "confirmed" : "cancelled"}, updated_at = now()
          WHERE id = ${action.id};
        `;

        if (deleted.length === 0) {
          return {
            handled: true,
            replyText: `⚠️ *Gagal Menghapus Jadwal*: ${failed.map((f) => `${f.title} (${f.reason})`).join("; ")}`,
          };
        }

        return {
          handled: true,
          replyText: buildBatchDeletedScheduleReply({ salutation, deleted, failed }),
        };
      }

      try {
        await deleteScheduleAction(tx, owner.owner_id, payload.schedule_id);
        await tx`
          UPDATE pending_actions
          SET status = 'confirmed', updated_at = now()
          WHERE id = ${action.id};
        `;
        return {
          handled: true,
          replyText: `✅ *Jadwal Berhasil Dihapus!*\n\nBaik ${salutation}, agenda "${payload.title}" telah dibatalkan dari Google Calendar dan kalender usaha Anda.`,
        };
      } catch (err: any) {
        confirmLogger.error("Gagal menghapus jadwal dari konfirmasi owner", err);
        return {
          handled: true,
          replyText: `⚠️ *Gagal Menghapus Jadwal*: ${err.message}`,
        };
      }
    }

    return { handled: false };
  }
}
