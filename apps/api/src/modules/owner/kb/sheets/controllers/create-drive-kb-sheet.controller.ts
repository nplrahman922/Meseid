import type { Tx } from "../../../../../db/client";
import { handleOwnerValidationError, successResponse } from "../../../../../logs";
import { createDriveKbSheetAction } from "../actions/create-drive-kb-sheet.action";
import type { CreateDriveKbSheetInput } from "../kb-sheet.types";

/**
 * Controller untuk POST /api/owner/kb/sheets/create-in-drive
 */
export async function createDriveKbSheetController({
  body,
  owner,
  runOwnerTx,
  set,
}: {
  body: CreateDriveKbSheetInput;
  owner: { id: string };
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  try {
    const created = await createDriveKbSheetAction(runOwnerTx, owner.id, body);
    set.status = 201;
    return successResponse(created, "Google Spreadsheet baru berhasil dibuat di Google Drive Anda.");
  } catch (err: any) {
    return handleOwnerValidationError(
      set,
      err?.message || "Gagal membuat Google Spreadsheet baru di Google Drive.",
      "title"
    );
  }
}
