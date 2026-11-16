import { Tx } from "../../../../db/client";
import { successResponse, errorResponse } from "../../../../logs";
import { updateBookingSettingsAction } from "../actions/update-booking-settings.action";
import type { CustomerBookingConfig } from "../jadwal.types";

/**
 * Controller untuk PUT /api/owner/jadwal/booking-settings
 */
export async function updateBookingSettingsController({
  owner,
  body,
  runOwnerTx,
  set,
}: {
  owner: { id: string };
  body: Partial<CustomerBookingConfig>;
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  try {
    const data = await runOwnerTx(async (tx) => {
      return await updateBookingSettingsAction(tx, owner.id, body);
    });
    return successResponse({ data }, "Pengaturan booking jadwal tamu berhasil disimpan");
  } catch (err: any) {
    return errorResponse(set, "UPDATE_FAILED", err.message, 400);
  }
}
