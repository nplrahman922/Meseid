import type { Tx } from "../../../../../db/client";
import { successResponse, validationErrorResponse } from "../../../../../logs";
import { publishOwnerRealtimeEvent } from "../../../../realtime";
import { createSubPersonaAction } from "../actions/create-sub-persona.action";
import type { CreateSubPersonaInput } from "../sub-persona.types";

export async function createSubPersonaController({
  body,
  owner,
  runOwnerTx,
  set,
}: {
  body: CreateSubPersonaInput;
  owner: { id: string };
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: any;
}) {
  try {
    const item = await runOwnerTx((tx) => createSubPersonaAction(tx, owner.id, body));
    publishOwnerRealtimeEvent(owner.id, ["persona"], "sub_persona_created");
    set.status = 201;
    return successResponse({ item }, "Sub-persona berhasil dibuat.");
  } catch (err: any) {
    return validationErrorResponse(set, err?.message || "Gagal membuat sub-persona.");
  }
}
