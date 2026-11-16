import { Tx } from "../../../../db/client";
import { getBookingSettingsAction, normalizeCustomerBookingConfig } from "./get-booking-settings.action";
import type { BookingSettingsPayload, CustomerBookingConfig } from "../jadwal.types";

/**
 * Memperbarui konfigurasi saklar ON/OFF booking tamu dan preferensi notifikasi owner.
 */
export async function updateBookingSettingsAction(
  tx: Tx,
  ownerId: string,
  input: Partial<CustomerBookingConfig>
): Promise<BookingSettingsPayload> {
  const current = await getBookingSettingsAction(tx, ownerId);
  const nextConfig = normalizeCustomerBookingConfig({
    enabled: input.enabled ?? current.enabled,
    notify_owner: input.notify_owner ?? current.notify_owner,
    notify_channel: input.notify_channel ?? current.notify_channel,
    notify_customer_on_decision:
      input.notify_customer_on_decision ?? current.notify_customer_on_decision,
    custom_recipient:
      input.custom_recipient !== undefined ? input.custom_recipient : current.custom_recipient,
  });

  await tx`
    UPDATE bot_configs
    SET customer_booking_config = ${JSON.stringify(nextConfig)}::jsonb,
        updated_at = now()
    WHERE owner_id = ${ownerId}::uuid;
  `;

  return await getBookingSettingsAction(tx, ownerId);
}
