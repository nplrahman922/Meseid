import { Tx } from "../../../../db/client";
import { successResponse, errorResponse } from "../../../../logs";
import { getReminderSettingsAction } from "../actions/get-reminder-settings.action";

/**
 * Controller untuk GET /api/owner/jadwal/reminder-settings
 */
export async function getReminderSettingsController({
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
      return await getReminderSettingsAction(tx, owner.id);
    });
    return successResponse({ data });
  } catch (err: any) {
    return errorResponse(set, "FETCH_FAILED", err.message, 500);
  }
}
