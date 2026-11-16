import { Tx } from "../../../../db/client";
import { successResponse, errorResponse } from "../../../../logs";
import { updateReminderSettingsAction } from "../actions/update-reminder-settings.action";
import type { ScheduleReminderConfig } from "../jadwal.types";

/**
 * Controller untuk PUT /api/owner/jadwal/reminder-settings
 */
export async function updateReminderSettingsController({
  owner,
  body,
  runOwnerTx,
  set,
}: {
  owner: { id: string };
  body: Partial<ScheduleReminderConfig>;
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  try {
    const data = await runOwnerTx(async (tx) => {
      return await updateReminderSettingsAction(tx, owner.id, body);
    });
    return successResponse({ data }, "Pengaturan default pengingat jadwal berhasil disimpan");
  } catch (err: any) {
    return errorResponse(set, "UPDATE_FAILED", err.message, 400);
  }
}
