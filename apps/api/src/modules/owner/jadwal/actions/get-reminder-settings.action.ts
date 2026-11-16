import { Tx } from "../../../../db/client";
import { resolveReminderTargetsAction } from "./resolve-reminder-targets.action";
import type {
  ReminderPreferredChannel,
  ReminderSettingsPayload,
  ScheduleReminderConfig,
} from "../jadwal.types";

export const DEFAULT_SCHEDULE_REMINDER_CONFIG: ScheduleReminderConfig = {
  enabled: true,
  lead_minutes: [10],
  notify_on_start: true,
  preferred_channel: "auto",
  custom_recipient: null,
};

export function normalizeReminderConfig(raw: any): ScheduleReminderConfig {
  let obj = raw;
  if (typeof obj === "string") {
    try {
      obj = JSON.parse(obj);
    } catch {
      obj = {};
    }
  }
  if (!obj || typeof obj !== "object") obj = {};

  const leads: number[] = Array.isArray(obj.lead_minutes)
    ? Array.from(
        new Set<number>(
          obj.lead_minutes
            .map((n: any) => Math.round(Number(n)))
            .filter((n: number) => Number.isFinite(n) && n > 0 && n <= 10080)
        )
      ).sort((a, b) => b - a)
    : [...DEFAULT_SCHEDULE_REMINDER_CONFIG.lead_minutes];

  const validChannels: ReminderPreferredChannel[] = ["auto", "whatsapp", "telegram", "both"];
  const preferredChannel: ReminderPreferredChannel = validChannels.includes(obj.preferred_channel)
    ? obj.preferred_channel
    : "auto";

  return {
    enabled: obj.enabled !== false,
    lead_minutes: leads,
    notify_on_start: obj.notify_on_start !== false,
    preferred_channel: preferredChannel,
    custom_recipient:
      typeof obj.custom_recipient === "string" && obj.custom_recipient.trim()
        ? obj.custom_recipient.trim()
        : null,
  };
}

/**
 * Mengambil konfigurasi default pengingat jadwal Owner beserta status kesiapan kanal WA & Telegram.
 */
export async function getReminderSettingsAction(
  tx: Tx,
  ownerId: string
): Promise<ReminderSettingsPayload> {
  const [row] = await tx<{ schedule_reminder_config: any }[]>`
    SELECT schedule_reminder_config
    FROM bot_configs
    WHERE owner_id = ${ownerId}::uuid
    LIMIT 1;
  `;

  const config = normalizeReminderConfig(row?.schedule_reminder_config);
  const resolved = await resolveReminderTargetsAction(
    tx,
    ownerId,
    config.preferred_channel,
    config.custom_recipient
  );

  return {
    ...config,
    channels: resolved.channels,
  };
}
