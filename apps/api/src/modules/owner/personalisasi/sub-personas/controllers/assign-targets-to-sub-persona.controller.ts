import type { Tx } from "../../../../../db/client";
import { successResponse, validationErrorResponse } from "../../../../../logs";
import { publishOwnerRealtimeEvent } from "../../../../realtime";
import {
  assignTargetsToSubPersonaAction,
  type AssignSubPersonaTargetsInput,
} from "../actions/assign-targets-to-sub-persona.action";

export async function assignTargetsToSubPersonaController({
  params,
  body,
  owner,
  runOwnerTx,
  set,
}: {
  params: { id: string };
  body: AssignSubPersonaTargetsInput;
  owner: { id: string };
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: any;
}) {
  try {
    const result = await runOwnerTx((tx) =>
      assignTargetsToSubPersonaAction(tx, owner.id, params.id, body)
    );
    if (!result) {
      set.status = 404;
      return { error: "NOT_FOUND", message: "Sub-persona tidak ditemukan." };
    }
    publishOwnerRealtimeEvent(owner.id, ["persona", "kanal"], "sub_persona_targets_assigned");
    return successResponse(result, "Penugasan kontak/grup ke sub-persona berhasil diperbarui.");
  } catch (err: any) {
    return validationErrorResponse(set, err?.message || "Gagal memperbarui target sub-persona.");
  }
}
