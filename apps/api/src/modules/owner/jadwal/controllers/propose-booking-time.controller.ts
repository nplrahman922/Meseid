import { Tx } from "../../../../db/client";
import { successResponse, errorResponse } from "../../../../logs";
import { proposeBookingTimeAction } from "../actions/propose-booking-time.action";
import type { ProposeBookingTimeInput } from "../jadwal.types";

/**
 * Controller untuk POST /api/owner/jadwal/bookings/:id/propose-time
 */
export async function proposeBookingTimeController({
  owner,
  params,
  body,
  runOwnerTx,
  set,
}: {
  owner: { id: string };
  params: { id: string };
  body: ProposeBookingTimeInput;
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  try {
    const data = await runOwnerTx(async (tx) => {
      return await proposeBookingTimeAction(tx, owner.id, params.id, body);
    });

    return successResponse({ data }, "Usulan waktu baru berhasil dikirim ke pelanggan");
  } catch (err: any) {
    const isConflict = err.message?.includes("bertabrakan");
    return errorResponse(
      set,
      isConflict ? "CONFLICT" : "PROPOSE_TIME_FAILED",
      err.message,
      isConflict ? 409 : 400
    );
  }
}
