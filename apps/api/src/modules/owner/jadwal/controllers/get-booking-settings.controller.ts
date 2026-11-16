import { Tx } from "../../../../db/client";
import { successResponse, errorResponse } from "../../../../logs";
import { getBookingSettingsAction } from "../actions/get-booking-settings.action";

/**
 * Controller untuk GET /api/owner/jadwal/booking-settings
 */
export async function getBookingSettingsController({
  owner,
  runOwnerTx,
  set,
}: {
  owner: { id: string };
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  try {
    const data = await runOwnerTx(async (tx) => {
      return await getBookingSettingsAction(tx, owner.id);
    });
    return successResponse({ data });
  } catch (err: any) {
    return errorResponse(set, "FETCH_FAILED", err.message, 500);
  }
}
