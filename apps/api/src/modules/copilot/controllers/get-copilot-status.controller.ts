import type { Tx } from "../../../db/client";
import type { AuthenticatedOwner } from "../../../middleware/auth";
import { errorResponse, successResponse, type SetContext } from "../../../logs";
import { getCopilotAvailabilityAction } from "../actions/get-copilot-availability.action";

export async function getCopilotStatusController({
  owner,
  runOwnerTx,
  set,
}: {
  owner: AuthenticatedOwner;
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: SetContext;
}) {
  try {
    const copilot = await runOwnerTx((tx) => getCopilotAvailabilityAction(tx, owner.id));
    return successResponse({ copilot }, "Status Asisten Copilot berhasil dimuat");
  } catch (err: any) {
    return errorResponse(
      set,
      "GET_COPILOT_STATUS_FAILED",
      err?.message || "Gagal memuat status Asisten Copilot",
      500
    );
  }
}
