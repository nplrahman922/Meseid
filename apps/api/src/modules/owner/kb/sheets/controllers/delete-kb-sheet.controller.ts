import type { Tx } from "../../../../../db/client";
import { successResponse } from "../../../../../logs";
import { deleteKbSheetAction } from "../actions/delete-kb-sheet.action";

/**
 * Controller untuk DELETE /api/owner/kb/sheets/:id
 */
export async function deleteKbSheetController({
  params,
  owner,
  runOwnerTx,
  set,
}: {
  params: { id: string };
  owner: { id: string };
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  const deleted = await runOwnerTx((tx) => deleteKbSheetAction(tx, owner.id, params.id));
  if (!deleted) {
    set.status = 404;
    return {
      error: "NOT_FOUND",
      message: "Sumber Live Spreadsheet tidak ditemukan.",
    };
  }
  return successResponse(
    undefined,
    "Tautan Live Spreadsheet berhasil dihapus (file asli di Google Drive tetap aman)."
  );
}
