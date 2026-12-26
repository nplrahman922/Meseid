import type { Tx } from "../../../../../db/client";
import { handleOwnerValidationError, successResponse } from "../../../../../logs";
import { createKbSheetAction } from "../actions/create-kb-sheet.action";
import type { CreateKbSheetInput } from "../kb-sheet.types";

/**
 * Controller untuk POST /api/owner/kb/sheets
 */
export async function createKbSheetController({
  body,
  owner,
  runOwnerTx,
  set,
}: {
  body: CreateKbSheetInput;
  owner: { id: string };
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  try {
    const item = await createKbSheetAction(runOwnerTx, owner.id, body);
    set.status = 201;
    return successResponse({ item }, "Sumber Live Spreadsheet berhasil ditautkan dan disinkronkan.");
  } catch (err: any) {
    return handleOwnerValidationError(
      set,
      err?.message || "Gagal menautkan sumber Live Spreadsheet.",
      "spreadsheetUrlOrId"
    );
  }
}
