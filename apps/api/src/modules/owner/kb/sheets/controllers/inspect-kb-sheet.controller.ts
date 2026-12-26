import type { Tx } from "../../../../../db/client";
import { handleOwnerValidationError, successResponse } from "../../../../../logs";
import { inspectKbSheetAction } from "../actions/inspect-kb-sheet.action";
import type { InspectKbSheetInput } from "../kb-sheet.types";

/**
 * Controller untuk POST /api/owner/kb/sheets/inspect
 */
export async function inspectKbSheetController({
  body,
  owner,
  runOwnerTx,
  set,
}: {
  body: InspectKbSheetInput;
  owner: { id: string };
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  try {
    const result = await inspectKbSheetAction(runOwnerTx, owner.id, body);
    return successResponse(result, "Pratinjau Google Sheets berhasil dimuat.");
  } catch (err: any) {
    return handleOwnerValidationError(
      set,
      err?.message || "Gagal memuat pratinjau Google Sheets.",
      "spreadsheetUrlOrId"
    );
  }
}
