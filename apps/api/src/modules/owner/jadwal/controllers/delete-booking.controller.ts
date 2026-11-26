import { Tx } from "../../../../db/client";
import { successResponse, errorResponse } from "../../../../logs";
import { deleteBookingAction } from "../actions/delete-booking.action";

/**
 * Controller untuk DELETE /api/owner/jadwal/bookings/:id
 */
export async function deleteBookingController({
  owner,
  params,
  runOwnerTx,
  set,
}: {
  owner: { id: string };
  params: { id: string };
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  try {
    const data = await runOwnerTx(async (tx) => {
      return await deleteBookingAction(tx, owner.id, params.id);
    });

    return successResponse(data, "Permohonan berhasil dihapus dari antrean.");
  } catch (err: any) {
    return errorResponse(set, "DELETE_BOOKING_FAILED", err.message || "Gagal menghapus permohonan.", 400);
  }
}
