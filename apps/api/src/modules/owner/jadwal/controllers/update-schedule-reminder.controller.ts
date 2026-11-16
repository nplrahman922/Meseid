import { Tx } from "../../../../db/client";
import { successResponse, errorResponse } from "../../../../logs";
import { updateScheduleReminderAction } from "../actions/update-schedule-reminder.action";
import type { UpdateScheduleReminderInput } from "../jadwal.types";

/**
 * Controller untuk PUT /api/owner/jadwal/schedules/:id/reminder
 */
export async function updateScheduleReminderController({
  owner,
  params,
  body,
  runOwnerTx,
  set,
}: {
  owner: { id: string };
  params: { id: string };
  body: UpdateScheduleReminderInput;
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  try {
    const data = await runOwnerTx(async (tx) => {
      return await updateScheduleReminderAction(tx, owner.id, params.id, body);
    });
    return successResponse({ data }, "Pengingat khusus agenda berhasil diperbarui");
  } catch (err: any) {
    const notFound = err.message?.includes("tidak ditemukan");
    return errorResponse(set, notFound ? "NOT_FOUND" : "UPDATE_FAILED", err.message, notFound ? 404 : 400);
  }
}
