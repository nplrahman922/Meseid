import type { Tx } from "../../../../../db/client";
import { successResponse, validationErrorResponse } from "../../../../../logs";
import { publishOwnerRealtimeEvent } from "../../../../realtime";
import {
  syncSubPersonaKbAction,
  type SyncSubPersonaKbInput,
} from "../actions/sync-sub-persona-kb.action";

export async function syncSubPersonaKbController({
  params,
  body,
  owner,
  runOwnerTx,
  set,
}: {
  params: { id: string };
  body: SyncSubPersonaKbInput;
  owner: { id: string };
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: any;
}) {
  try {
    const result = await runOwnerTx((tx) =>
      syncSubPersonaKbAction(tx, owner.id, params.id, body)
    );
    if (!result) {
      set.status = 404;
      return { error: "NOT_FOUND", message: "Sub-persona tidak ditemukan." };
    }
    publishOwnerRealtimeEvent(owner.id, ["persona", "kb"], "sub_persona_kb_synced");
    return successResponse(result, "Tautan Knowledge Base sub-persona berhasil diperbarui.");
  } catch (err: any) {
    return validationErrorResponse(set, err?.message || "Gagal memperbarui tautan KB sub-persona.");
  }
}
