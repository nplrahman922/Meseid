import { Tx } from "../../../../db/client";
import { resolveReminderTargetsAction } from "./resolve-reminder-targets.action";
import type {
  BookingSettingsPayload,
  CustomerBookingConfig,
  CustomerBookingPreferredChannel,
} from "../jadwal.types";

export const DEFAULT_CUSTOMER_BOOKING_CONFIG: CustomerBookingConfig = {
  enabled: false,
  notify_owner: true,
  notify_channel: "auto",
  notify_customer_on_decision: true,
  custom_recipient: null,
};

/**
 * Menormalkan JSONB customer_booking_config agar selalu lengkap dan aman dipakai di runtime.
 */
export function normalizeCustomerBookingConfig(raw: any): CustomerBookingConfig {
  let obj = raw;
  if (typeof obj === "string") {
    try {
      obj = JSON.parse(obj);
    } catch {
      obj = {};
    }
  }
  if (!obj || typeof obj !== "object") obj = {};

  const validChannels: CustomerBookingPreferredChannel[] = ["auto", "whatsapp", "telegram", "both"];
  const notifyChannel: CustomerBookingPreferredChannel = validChannels.includes(obj.notify_channel)
    ? obj.notify_channel
    : DEFAULT_CUSTOMER_BOOKING_CONFIG.notify_channel;

  return {
    enabled: obj.enabled === true,
    notify_owner: obj.notify_owner !== false,
    notify_channel: notifyChannel,
    notify_customer_on_decision: obj.notify_customer_on_decision !== false,
    custom_recipient:
      typeof obj.custom_recipient === "string" && obj.custom_recipient.trim()
        ? obj.custom_recipient.trim()
        : null,
  };
}

/**
 * Mengambil konfigurasi saklar booking tamu dan notifikasi owner beserta kesiapan kanal WA/Telegram.
 */
export async function getBookingSettingsAction(
  tx: Tx,
  ownerId: string
): Promise<BookingSettingsPayload> {
  const [row] = await tx<{ customer_booking_config: any }[]>`
    SELECT customer_booking_config
    FROM bot_configs
    WHERE owner_id = ${ownerId}::uuid
    LIMIT 1;
  `;

  const config = normalizeCustomerBookingConfig(row?.customer_booking_config);
  const resolved = await resolveReminderTargetsAction(
    tx,
    ownerId,
    config.notify_channel,
    config.custom_recipient
  );

  return {
    ...config,
    channels: resolved.channels,
  };
}
