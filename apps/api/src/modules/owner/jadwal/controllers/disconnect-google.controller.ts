import { Tx } from "../../../../db/client";
import { successResponse, errorResponse } from "../../../../logs";
import { disconnectGoogleAction } from "../actions/disconnect-google.action";

/**
 * Controller untuk DELETE /api/owner/jadwal/google-disconnect
 */
export async function disconnectGoogleController({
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
      return await disconnectGoogleAction(tx, owner.id);
    });

    return successResponse({ data }, "Koneksi Google Calendar berhasil diputus");
  } catch (err: any) {
    return errorResponse(set, "DISCONNECT_FAILED", `Gagal memutus koneksi Google: ${err.message}`, 500);
  }
}
