import { Tx } from "../../../../db/client";
import { successResponse } from "../../../../logs";
import { deleteKbMediaAction } from "../actions/delete-kb-media.action";

/**
 * Controller untuk DELETE /api/owner/kb/:id/media/:mediaId
 */
export async function deleteKbMediaController({
  params,
  owner,
  runOwnerTx,
  set,
}: {
  params: { id: string; mediaId: string };
  owner: { id: string };
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  const deleted = await runOwnerTx(async (tx) => {
    return await deleteKbMediaAction(tx, owner.id, params.id, params.mediaId);
  });

  if (!deleted) {
    set.status = 404;
    return {
      error: "NOT_FOUND",
      message: "Foto lampiran knowledge base tidak ditemukan.",
    };
  }

  return successResponse(undefined, "Foto lampiran knowledge base berhasil dihapus.");
}
