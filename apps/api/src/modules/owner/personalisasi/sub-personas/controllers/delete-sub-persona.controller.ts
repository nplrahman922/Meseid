import type { Tx } from "../../../../../db/client";
import { successResponse } from "../../../../../logs";
import { publishOwnerRealtimeEvent } from "../../../../realtime";
import { deleteSubPersonaAction } from "../actions/delete-sub-persona.action";

export async function deleteSubPersonaController({
  params,
  owner,
  runOwnerTx,
  set,
}: {
  params: { id: string };
  owner: { id: string };
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: any;
}) {
  const res = await runOwnerTx((tx) => deleteSubPersonaAction(tx, owner.id, params.id));
  if (!res.deleted) {
    set.status = 404;
    return { error: "NOT_FOUND", message: "Sub-persona tidak ditemukan." };
  }
  publishOwnerRealtimeEvent(owner.id, ["persona", "kanal", "kb"], "sub_persona_deleted");
  return successResponse({ deleted: true, name: res.name }, "Sub-persona berhasil dihapus.");
}
