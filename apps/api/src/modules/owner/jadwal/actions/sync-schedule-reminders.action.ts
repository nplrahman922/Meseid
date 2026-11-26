import { Tx } from "../../../../db/client";
import { getReminderSettingsAction } from "./get-reminder-settings.action";
import { resolveScheduleOriginTargets } from "./resolve-schedule-origin-targets.helper";

const DUE_REMINDER_GRACE_MS = 15 * 60_000;

export interface SyncScheduleRemindersResult {
  scheduleId: string;
  scheduledCount: number;
  skippedTightMinutes: number[];
  skippedPastStart: boolean;
  cancelledCount: number;
}

async function cancelAllPendingReminders(
  tx: Tx,
  ownerId: string,
  scheduleId: string
): Promise<number> {
  const rows = await tx<{ id: string }[]>`
    UPDATE reminders
    SET status = 'cancelled', updated_at = now()
    WHERE schedule_id = ${scheduleId}::uuid
      AND owner_id = ${ownerId}::uuid
      AND status = 'pending'
    RETURNING id;
  `;
  return rows.length;
}

/**
 * Menyinkronkan baris antrean tabel `reminders` untuk 1 jadwal secara Hybrid:
 * - Memakai override per-meet bila diisi, atau fallback ke Default Global Owner.
 * - Skip pembuatan pengingat pra-acara baru bila waktunya sudah lewat/mepet (remind_at <= now).
 * - Melindungi pengingat `pending` yang baru jatuh tempo (grace window 15 menit) agar tidak terhapus
 *   oleh sync Google Calendar sebelum worker dispatcher sempat mengirimkannya.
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
    origin_channel: string | null;
    origin_chat_id: string | null;
    origin_chat_type: string | null;
  }[]>`
    SELECT id, status, start_at, reminder_minutes_override, notify_on_start_override,
           origin_channel, origin_chat_id, origin_chat_type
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

  const startDate = new Date(sched.start_at);
  const startMs = startDate.getTime();

  if (sched.status !== "confirmed" || Number.isNaN(startMs)) {
    const cancelledCount = await cancelAllPendingReminders(tx, ownerId, scheduleId);
    return {
      scheduleId,
      scheduledCount: 0,
      skippedTightMinutes: [],
      skippedPastStart: !Number.isNaN(startMs) && startMs <= nowMs,
      cancelledCount,
    };
  }

  if (startMs <= nowMs) {
    const graceCutoffIso = new Date(nowMs - DUE_REMINDER_GRACE_MS).toISOString();
    const nowIso = now.toISOString();
    const cancelledRows = await tx<{ id: string }[]>`
      UPDATE reminders
      SET status = 'cancelled', updated_at = now()
      WHERE schedule_id = ${scheduleId}::uuid
        AND owner_id = ${ownerId}::uuid
        AND status = 'pending'
        AND (remind_at > ${nowIso}::timestamptz OR remind_at < ${graceCutoffIso}::timestamptz)
      RETURNING id;
    `;
    return {
      scheduleId,
      scheduledCount: 0,
      skippedTightMinutes: [],
      skippedPastStart: true,
      cancelledCount: cancelledRows.length,
    };
  }

  const settings = await getReminderSettingsAction(tx, ownerId);
  const hasLeadOverride =
    sched.reminder_minutes_override !== null && sched.reminder_minutes_override !== undefined;
  const hasStartOverride =
    sched.notify_on_start_override !== null && sched.notify_on_start_override !== undefined;

  if (!settings.enabled && !hasLeadOverride && !hasStartOverride) {
    const cancelledCount = await cancelAllPendingReminders(tx, ownerId, scheduleId);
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
  const dueGraceOffsets = new Map<number, number>();

  for (const lead of effectiveLeads) {
    const remindMs = startMs - lead * 60_000;
    if (remindMs <= nowMs) {
      skippedTightMinutes.push(lead);
      if (nowMs - remindMs <= DUE_REMINDER_GRACE_MS) {
        dueGraceOffsets.set(lead, remindMs);
      }
    } else {
      activeOffsets.push({ leadMinutes: lead, remindAt: new Date(remindMs) });
    }
  }

  if (effectiveNotifyOnStart) {
    activeOffsets.push({ leadMinutes: 0, remindAt: startDate });
  }

  const resolvedTargets =
    activeOffsets.length > 0 || dueGraceOffsets.size > 0
      ? await resolveScheduleOriginTargets(
          tx,
          ownerId,
          {
            origin_channel: sched.origin_channel,
            origin_chat_id: sched.origin_chat_id,
            origin_chat_type: sched.origin_chat_type,
          },
          settings.preferred_channel,
          settings.custom_recipient
        )
      : [];

  if (resolvedTargets.length === 0 || (activeOffsets.length === 0 && dueGraceOffsets.size === 0)) {
    const cancelledCount = await cancelAllPendingReminders(tx, ownerId, scheduleId);
    return {
      scheduleId,
      scheduledCount: 0,
      skippedTightMinutes,
      skippedPastStart: false,
      cancelledCount,
    };
  }

  const validTargetKeys = new Set(resolvedTargets.map((t) => `${t.channel}:${t.recipient}`));
  const activeLeadSet = new Set(activeOffsets.map((o) => o.leadMinutes));

  const existingPending = await tx<{
    id: string;
    channel: string;
    recipient: string;
    lead_minutes: number;
    remind_at: Date | string;
  }[]>`
    SELECT id, channel, recipient, lead_minutes, remind_at
    FROM reminders
    WHERE schedule_id = ${scheduleId}::uuid
      AND owner_id = ${ownerId}::uuid
      AND status = 'pending';
  `;

  const staleIds = existingPending
    .filter((row) => {
      if (!validTargetKeys.has(`${row.channel}:${row.recipient}`)) return true;
      if (activeLeadSet.has(row.lead_minutes)) return false;
      const expectedDueMs = dueGraceOffsets.get(row.lead_minutes);
      if (expectedDueMs === undefined) return true;
      const rowRemindMs = new Date(row.remind_at).getTime();
      return Number.isNaN(rowRemindMs) || Math.abs(rowRemindMs - expectedDueMs) > 1000;
    })
    .map((row) => row.id);

  let cancelledCount = 0;
  if (staleIds.length > 0) {
    const cancelledRows = await tx<{ id: string }[]>`
      UPDATE reminders
      SET status = 'cancelled', updated_at = now()
      WHERE schedule_id = ${scheduleId}::uuid
        AND owner_id = ${ownerId}::uuid
        AND status = 'pending'
        AND id = ANY(${`{${staleIds.join(",")}}`}::uuid[])
      RETURNING id;
    `;
    cancelledCount = cancelledRows.length;
  }

  let scheduledCount = 0;
  for (const target of resolvedTargets) {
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
            status = CASE
              WHEN reminders.status = 'sending' THEN 'sending'
              WHEN reminders.status = 'sent' AND reminders.remind_at = EXCLUDED.remind_at THEN 'sent'
              ELSE 'pending'
            END,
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
