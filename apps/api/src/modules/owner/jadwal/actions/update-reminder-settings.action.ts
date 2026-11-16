import { Tx } from "../../../../db/client";
import { getReminderSettingsAction, normalizeReminderConfig } from "./get-reminder-settings.action";
import { syncScheduleRemindersAction } from "./sync-schedule-reminders.action";
import type { ReminderSettingsPayload, ScheduleReminderConfig } from "../jadwal.types";

/**
 * Memperbarui konfigurasi Default Global pengingat Owner dan hanya me-rebuild
 * jadwal masa depan yang tidak memiliki override khusus per-meet.
 */
export async function updateReminderSettingsAction(
  tx: Tx,
  ownerId: string,
  input: Partial<ScheduleReminderConfig>,
  options?: { now?: Date }
): Promise<ReminderSettingsPayload & { rebuiltSchedules: number }> {
  const current = await getReminderSettingsAction(tx, ownerId);
  const nextConfig = normalizeReminderConfig({
    enabled: input.enabled ?? current.enabled,
    lead_minutes: input.lead_minutes ?? current.lead_minutes,
    notify_on_start: input.notify_on_start ?? current.notify_on_start,
    preferred_channel: input.preferred_channel ?? current.preferred_channel,
    custom_recipient:
      input.custom_recipient !== undefined ? input.custom_recipient : current.custom_recipient,
  });

  await tx`
    UPDATE bot_configs
    SET schedule_reminder_config = ${JSON.stringify(nextConfig)}::jsonb,
        updated_at = now()
    WHERE owner_id = ${ownerId}::uuid;
  `;

  // Rebuild hanya jadwal masa depan yang mengikuti default global
  const rows = await tx<{ id: string }[]>`
    SELECT id
    FROM schedules
    WHERE owner_id = ${ownerId}::uuid
      AND status = 'confirmed'
      AND start_at > ${options?.now ? options.now.toISOString() : new Date().toISOString()}::timestamptz
      AND (reminder_minutes_override IS NULL OR notify_on_start_override IS NULL);
  `;

  for (const row of rows) {
    await syncScheduleRemindersAction(tx, ownerId, row.id, options);
  }

  const refreshed = await getReminderSettingsAction(tx, ownerId);
  return {
    ...refreshed,
    rebuiltSchedules: rows.length,
  };
}
