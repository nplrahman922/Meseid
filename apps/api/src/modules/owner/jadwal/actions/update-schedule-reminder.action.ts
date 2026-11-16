import { Tx } from "../../../../db/client";
import { syncScheduleRemindersAction } from "./sync-schedule-reminders.action";
import type { ScheduleRecord, UpdateScheduleReminderInput } from "../jadwal.types";

/**
 * Mengatur atau mereset pengingat khusus (override) pada satu jadwal tertentu,
 * lalu langsung menyinkronkan ulang antrean `reminders` untuk jadwal tersebut.
 */
export async function updateScheduleReminderAction(
  tx: Tx,
  ownerId: string,
  scheduleId: string,
  input: UpdateScheduleReminderInput,
  options?: { now?: Date }
): Promise<{
  schedule: ScheduleRecord;
  scheduledCount: number;
  skippedTightMinutes: number[];
}> {
  const normalizedLeads =
    input.reminder_minutes_override === null || input.reminder_minutes_override === undefined
      ? null
      : Array.from(
          new Set(
            input.reminder_minutes_override
              .map((n) => Math.round(Number(n)))
              .filter((n) => Number.isFinite(n) && n > 0 && n <= 10080)
          )
        ).sort((a, b) => b - a);

  const notifyOverride =
    input.notify_on_start_override === undefined ? null : input.notify_on_start_override;
  const leadsPgLiteral =
    normalizedLeads === null ? null : `{${normalizedLeads.join(",")}}`;

  const updated = await tx<ScheduleRecord[]>`
    UPDATE schedules
    SET reminder_minutes_override = ${leadsPgLiteral}::integer[],
        notify_on_start_override = ${notifyOverride}::boolean,
        updated_at = now()
    WHERE id = ${scheduleId}::uuid
      AND owner_id = ${ownerId}::uuid
      AND status = 'confirmed'
    RETURNING id, owner_id, google_event_id, title, start_at, end_at, status, source,
              reminder_minutes_override, notify_on_start_override, created_at, updated_at;
  `;

  if (updated.length === 0) {
    throw new Error("Jadwal aktif tidak ditemukan atau tidak memiliki akses.");
  }

  const syncRes = await syncScheduleRemindersAction(tx, ownerId, scheduleId, options);
  return {
    schedule: updated[0]!,
    scheduledCount: syncRes.scheduledCount,
    skippedTightMinutes: syncRes.skippedTightMinutes,
  };
}
