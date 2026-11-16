import { Tx } from "../../../../db/client";
import { successResponse, errorResponse } from "../../../../logs";
import { listGoogleCalendarsAction } from "../actions/list-google-calendars.action";
import { GoogleSyncError } from "../actions/sync-google-calendar.action";

/**
 * Controller untuk GET /api/owner/jadwal/google-calendars
 */
export async function listGoogleCalendarsController({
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
      return await listGoogleCalendarsAction(tx, owner.id);
    });

    return successResponse({ data }, "Daftar kalender Google berhasil dimuat");
  } catch (err: any) {
    if (err instanceof GoogleSyncError) {
      return errorResponse(set, err.errorCode, err.message, err.httpStatus);
    }
    return errorResponse(set, "LIST_CALENDARS_FAILED", `Gagal memuat kalender Google: ${err.message}`, 500);
  }
}
