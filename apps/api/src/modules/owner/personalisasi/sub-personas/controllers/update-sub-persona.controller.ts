import type { Tx } from "../../../../../db/client";
import { successResponse, validationErrorResponse } from "../../../../../logs";
import { publishOwnerRealtimeEvent } from "../../../../realtime";
import { updateSubPersonaAction } from "../actions/update-sub-persona.action";
import type { UpdateSubPersonaInput } from "../sub-persona.types";

export async function updateSubPersonaController({
  params,
  body,
  owner,
  runOwnerTx,
  set,
}: {
  params: { id: string };
  body: UpdateSubPersonaInput;
  owner: { id: string };
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: any;
}) {
  try {
    const item = await runOwnerTx((tx) => updateSubPersonaAction(tx, owner.id, params.id, body));
    if (!item) {
      set.status = 404;
      return { error: "NOT_FOUND", message: "Sub-persona tidak ditemukan." };
    }
    publishOwnerRealtimeEvent(owner.id, ["persona"], "sub_persona_updated");
    return successResponse({ item }, "Sub-persona berhasil diperbarui.");
  } catch (err: any) {
    return validationErrorResponse(set, err?.message || "Gagal memperbarui sub-persona.");
  }
}
