import type { Tx } from "../../../../../db/client";
import { successResponse } from "../../../../../logs";
import { listKbSheetsAction } from "../actions/list-kb-sheets.action";

/**
 * Controller untuk GET /api/owner/kb/sheets
 */
export async function listKbSheetsController({
  owner,
  runOwnerTx,
}: {
  owner: { id: string };
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
}) {
  const result = await runOwnerTx((tx) => listKbSheetsAction(tx, owner.id));
  return successResponse(result, "Daftar sumber Live Spreadsheet berhasil diambil.");
}
