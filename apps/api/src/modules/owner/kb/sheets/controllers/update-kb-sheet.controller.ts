import type { Tx } from "../../../../../db/client";
import { handleOwnerValidationError, successResponse } from "../../../../../logs";
import { updateKbSheetAction } from "../actions/update-kb-sheet.action";
import type { UpdateKbSheetInput } from "../kb-sheet.types";

/**
 * Controller untuk PUT /api/owner/kb/sheets/:id
 */
export async function updateKbSheetController({
  params,
  body,
  owner,
  runOwnerTx,
  set,
}: {
  params: { id: string };
  body: UpdateKbSheetInput;
  owner: { id: string };
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  try {
    const item = await updateKbSheetAction(runOwnerTx, owner.id, params.id, body);
    if (!item) {
      set.status = 404;
      return {
        error: "NOT_FOUND",
        message: "Sumber Live Spreadsheet tidak ditemukan.",
      };
    }
    return successResponse({ item }, "Pengaturan Live Spreadsheet berhasil diperbarui.");
  } catch (err: any) {
    return handleOwnerValidationError(
      set,
      err?.message || "Gagal memperbarui pengaturan Live Spreadsheet."
    );
  }
}
