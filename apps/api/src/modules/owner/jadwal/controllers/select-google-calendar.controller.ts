import { Tx } from "../../../../db/client";
import { successResponse, errorResponse } from "../../../../logs";
import { selectGoogleCalendarAction } from "../actions/select-google-calendar.action";

/**
 * Controller untuk PUT /api/owner/jadwal/google-calendar
 */
export async function selectGoogleCalendarController({
  owner,
  body,
  runOwnerTx,
  set,
}: {
  owner: { id: string };
  body: { calendarId: string };
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  try {
    const data = await runOwnerTx(async (tx) => {
      return await selectGoogleCalendarAction(tx, owner.id, body.calendarId);
    });

    return successResponse({ data }, "Kalender Google utama berhasil diperbarui");
  } catch (err: any) {
    return errorResponse(set, "SELECT_CALENDAR_FAILED", err.message, 400);
  }
}
