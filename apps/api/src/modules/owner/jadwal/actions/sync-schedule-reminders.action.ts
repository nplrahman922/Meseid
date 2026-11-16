import { Tx } from "../../../../db/client";
import { getReminderSettingsAction } from "./get-reminder-settings.action";
import { resolveReminderTargetsAction } from "./resolve-reminder-targets.action";

export interface SyncScheduleRemindersResult {
  scheduleId: string;
  scheduledCount: number;
  skippedTightMinutes: number[];
  skippedPastStart: boolean;
  cancelledCount: number;
}

/**
 * Menyinkronkan baris antrean tabel `reminders` untuk 1 jadwal secara Hybrid:
 * - Memakai override per-meet bila diisi, atau fallback ke Default Global Owner.
 * - Skip ketat pengingat pra-acara yang waktunya sudah lewat/mepet (remind_at <= now).
 * - Tetap membuat baris tepat jam mulai (lead_minutes = 0) bila notify_on_start aktif & start_at > now.
 */
export async function syncScheduleRemindersAction(
  tx: Tx,
  ownerId: string,
  scheduleId: string,
  options?: { now?: Date }
): Promise<SyncScheduleRemindersResult> {
  const now = options?.now ?? new Date();
  const nowMs = now.getTime();

  const [sched] = await tx<{
    id: string;
    status: string;
    start_at: Date | string;
    reminder_minutes_override: number[] | null;
    notify_on_start_override: boolean | null;
  }[]>`
    SELECT id, status, start_at, reminder_minutes_override, notify_on_start_override
    FROM schedules
    WHERE id = ${scheduleId}::uuid AND owner_id = ${ownerId}::uuid
    LIMIT 1;
  `;

  if (!sched) {
    return {
      scheduleId,
      scheduledCount: 0,
      skippedTightMinutes: [],
      skippedPastStart: false,
      cancelledCount: 0,
    };
  }

  // Batalkan seluruh antrean pending lama terlebih dahulu agar rebuild bersih
  const cancelledRows = await tx<{ id: string }[]>`
    UPDATE reminders
    SET status = 'cancelled', updated_at = now()
    WHERE schedule_id = ${scheduleId}::uuid
      AND owner_id = ${ownerId}::uuid
      AND status = 'pending'
    RETURNING id;
  `;
  const cancelledCount = cancelledRows.length;

  const startDate = new Date(sched.start_at);
  const startMs = startDate.getTime();

  if (sched.status !== "confirmed" || Number.isNaN(startMs) || startMs <= nowMs) {
    return {
      scheduleId,
      scheduledCount: 0,
      skippedTightMinutes: [],
      skippedPastStart: startMs <= nowMs,
      cancelledCount,
    };
  }

  const settings = await getReminderSettingsAction(tx, ownerId);
  const hasLeadOverride =
    sched.reminder_minutes_override !== null && sched.reminder_minutes_override !== undefined;
  const hasStartOverride =
    sched.notify_on_start_override !== null && sched.notify_on_start_override !== undefined;

  if (!settings.enabled && !hasLeadOverride && !hasStartOverride) {
    return {
      scheduleId,
      scheduledCount: 0,
      skippedTightMinutes: [],
      skippedPastStart: false,
      cancelledCount,
    };
  }

  const effectiveLeads = Array.from(
    new Set(
      (hasLeadOverride ? sched.reminder_minutes_override! : settings.lead_minutes)
        .map((n) => Math.round(Number(n)))
        .filter((n) => Number.isFinite(n) && n > 0 && n <= 10080)
    )
  ).sort((a, b) => b - a);

  const effectiveNotifyOnStart = hasStartOverride
    ? Boolean(sched.notify_on_start_override)
    : settings.notify_on_start;

  const skippedTightMinutes: number[] = [];
  const activeOffsets: { leadMinutes: number; remindAt: Date }[] = [];

  for (const lead of effectiveLeads) {
    const remindMs = startMs - lead * 60_000;
    if (remindMs <= nowMs) {
      skippedTightMinutes.push(lead);
    } else {
      activeOffsets.push({ leadMinutes: lead, remindAt: new Date(remindMs) });
    }
  }

  if (effectiveNotifyOnStart) {
    activeOffsets.push({ leadMinutes: 0, remindAt: startDate });
  }

  if (activeOffsets.length === 0) {
    return {
      scheduleId,
      scheduledCount: 0,
      skippedTightMinutes,
      skippedPastStart: false,
      cancelledCount,
    };
  }

  const resolved = await resolveReminderTargetsAction(
    tx,
    ownerId,
    settings.preferred_channel,
    settings.custom_recipient
  );

  if (resolved.targets.length === 0) {
    return {
      scheduleId,
      scheduledCount: 0,
      skippedTightMinutes,
      skippedPastStart: false,
      cancelledCount,
    };
  }

  let scheduledCount = 0;
  for (const target of resolved.targets) {
    for (const item of activeOffsets) {
      await tx`
        INSERT INTO reminders (
          owner_id,
          schedule_id,
          channel,
          recipient,
          lead_minutes,
          remind_at,
          status
        )
        VALUES (
          ${ownerId}::uuid,
          ${scheduleId}::uuid,
          ${target.channel},
          ${target.recipient},
          ${item.leadMinutes},
          ${item.remindAt.toISOString()}::timestamptz,
          'pending'
        )
        ON CONFLICT (schedule_id, channel, recipient, lead_minutes) DO UPDATE
        SET remind_at = EXCLUDED.remind_at,
            status = CASE WHEN reminders.status = 'sent' THEN 'sent' ELSE 'pending' END,
            error_message = NULL,
            updated_at = now();
      `;
      scheduledCount++;
    }
  }

  return {
    scheduleId,
    scheduledCount,
    skippedTightMinutes,
    skippedPastStart: false,
    cancelledCount,
  };
}
