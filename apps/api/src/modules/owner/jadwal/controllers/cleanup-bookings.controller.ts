import { Tx } from "../../../../db/client";
import { successResponse, errorResponse } from "../../../../logs";
import { cleanupBookingsAction } from "../actions/cleanup-bookings.action";

/**
 * Controller untuk DELETE /api/owner/jadwal/bookings/cleanup
 */
export async function cleanupBookingsController({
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
      return await cleanupBookingsAction(tx, owner.id);
    });

    return successResponse(
      data,
      data.deletedCount > 0
        ? `${data.deletedCount} riwayat permohonan selesai/lewat berhasil dibersihkan.`
        : "Tidak ada riwayat permohonan selesai atau lewat untuk dibersihkan."
    );
  } catch (err: any) {
    return errorResponse(
      set,
      "CLEANUP_BOOKINGS_FAILED",
      err.message || "Gagal membersihkan riwayat permohonan.",
      400
    );
  }
}
