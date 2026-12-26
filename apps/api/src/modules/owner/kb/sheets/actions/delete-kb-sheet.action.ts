import type { Tx } from "../../../../../db/client";

/**
 * Menghapus tautan Live Spreadsheet dari Meseid (file asli di Google Drive tidak dihapus).
 */
export async function deleteKbSheetAction(
  tx: Tx,
  ownerId: string,
  sheetSourceId: string
): Promise<boolean> {
  const deleted = await tx<{ id: string }[]>`
    DELETE FROM kb_sheet_sources
    WHERE id = ${sheetSourceId}::uuid AND owner_id = ${ownerId}::uuid
    RETURNING id;
  `;
  return deleted.length > 0;
}
