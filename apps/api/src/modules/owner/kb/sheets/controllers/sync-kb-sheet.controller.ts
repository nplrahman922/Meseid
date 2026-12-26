import type { Tx } from "../../../../../db/client";
import { successResponse } from "../../../../../logs";
import { syncKbSheetAction } from "../actions/sync-kb-sheet.action";

/**
 * Controller untuk POST /api/owner/kb/sheets/:id/sync
 */
export async function syncKbSheetController({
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
  const result = await syncKbSheetAction(runOwnerTx, owner.id, params.id);
  if (!result) {
    set.status = 404;
    return {
      error: "NOT_FOUND",
      message: "Sumber Live Spreadsheet tidak ditemukan.",
    };
  }

  if (!result.synced) {
    return successResponse(
      { item: result.item, synced: false, errorMessage: result.errorMessage },
      result.errorMessage || "Sinkronisasi gagal; snapshot terakhir tetap dipertahankan."
    );
  }

  return successResponse(
    { item: result.item, synced: true },
    "Data Live Spreadsheet berhasil disinkronkan."
  );
}
