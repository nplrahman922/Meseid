import type { Tx } from "../../../db/client";
import {
  buildCreateRowDeveloperMetadataRequest,
  columnIndexToLetter,
  executeSpreadsheetBatchUpdate,
  getSheetValues,
  searchRowDeveloperMetadata,
} from "../../../adapters/google-workspace";

export type RowTrackingEntityType =
  | "journal_line"
  | "cash_entry"
  | "evidence"
  | "payable"
  | "receivable"
  | "asset";

export interface ResolveRowParams {
  ownerId: string;
  entityType: RowTrackingEntityType;
  entityId: string;
  refCode?: string | null;
  spreadsheetId: string;
  sheetId: number;
  actualTabTitle: string;
  refColumnIndex: number;
}

export interface ResolvedRowResult {
  rowNumber: number | null;
  source: "developer_metadata" | "fallback_ref_scan" | "db_row_map" | "new_row";
  lastChecksum: string | null;
  replantedMetadata: boolean;
}

export interface RowResolverDeps {
  searchMetadata?: typeof searchRowDeveloperMetadata;
  getValues?: typeof getSheetValues;
  batchUpdate?: typeof executeSpreadsheetBatchUpdate;
}

/**
 * Pelacakan 3-Lapis baris Google Sheets:
 * 1. `DeveloperMetadata` (`meseid_entity_id`) -> tahan sisip baris & geser posisi (Row 8 -> Row 11).
 * 2. Fallback scan kolom kunci (`No. Jurnal` / `Kode Aset`) + tanam ulang metadata bila terhapus.
 * 3. Lookup tabel `finance_sheet_row_map` (untuk `row_checksum` & cache baris).
 */
export async function resolveTrackedSheetRow(
  tx: Tx,
  accessToken: string,
  params: ResolveRowParams,
  deps: RowResolverDeps = {}
): Promise<ResolvedRowResult> {
  const searchMeta = deps.searchMetadata ?? searchRowDeveloperMetadata;
  const getValuesFn = deps.getValues ?? getSheetValues;
  const batchUpdateFn = deps.batchUpdate ?? executeSpreadsheetBatchUpdate;

  const [dbMap] = await tx<{ last_known_row: number; row_checksum: string }[]>`
    SELECT last_known_row, row_checksum
    FROM finance_sheet_row_map
    WHERE owner_id = ${params.ownerId}::uuid
      AND entity_type = ${params.entityType}
      AND entity_id = ${params.entityId}::uuid
      AND spreadsheet_id = ${params.spreadsheetId}
      AND sheet_id = ${params.sheetId}
    LIMIT 1;
  `;

  // Lapisan 1: DeveloperMetadata (wajib cocok sheetId tab yang sama, dilarang fallback ke tab lain)
  const metaRes = await searchMeta(accessToken, params.spreadsheetId, params.entityId);
  if (metaRes.ok && metaRes.data?.length) {
    const match = metaRes.data.find((m) => m.sheetId === params.sheetId);
    if (match) {
      const actualRow = match.startIndex + 1;
      if (dbMap && dbMap.last_known_row !== actualRow) {
        await tx`
          UPDATE finance_sheet_row_map
          SET last_known_row = ${actualRow}, sheet_name = ${params.actualTabTitle}, updated_at = now()
          WHERE owner_id = ${params.ownerId}::uuid
            AND entity_type = ${params.entityType}
            AND entity_id = ${params.entityId}::uuid
            AND spreadsheet_id = ${params.spreadsheetId};
        `;
      }
      return {
        rowNumber: actualRow,
        source: "developer_metadata",
        lastChecksum: dbMap?.row_checksum ?? null,
        replantedMetadata: false,
      };
    }
  }

  // Lapisan 2: Fallback scan kolom referensi (misal 'No. Jurnal' / 'Kode Aset') & tanam ulang metadata
  // Hindari menimpa baris milik entity_id lain (penting untuk Data_Jurnal yang punya baris Debit & Kredit dengan No. Jurnal sama)
  if (params.refCode?.trim() && params.refColumnIndex >= 0) {
    const claimedRows = await tx<{ last_known_row: number }[]>`
      SELECT last_known_row
      FROM finance_sheet_row_map
      WHERE owner_id = ${params.ownerId}::uuid
        AND spreadsheet_id = ${params.spreadsheetId}
        AND sheet_id = ${params.sheetId}
        AND entity_id <> ${params.entityId}::uuid;
    `;
    const claimedSet = new Set(claimedRows.map((r) => r.last_known_row));
    const colLetter = columnIndexToLetter(params.refColumnIndex);
    const colRange = `'${params.actualTabTitle}'!${colLetter}6:${colLetter}500`;
    const colRes = await getValuesFn(accessToken, params.spreadsheetId, colRange);
    if (colRes.ok && colRes.data?.length) {
      const targetRef = params.refCode.trim().toLowerCase();
      const idx = colRes.data.findIndex(
        (r, i) => !claimedSet.has(6 + i) && (r[0] || "").trim().toLowerCase() === targetRef
      );
      if (idx >= 0) {
        const foundRow = 6 + idx;
        const replantRes = await batchUpdateFn(accessToken, params.spreadsheetId, [
          buildCreateRowDeveloperMetadataRequest(
            params.sheetId,
            foundRow - 1,
            params.entityId
          ),
        ]);
        if (dbMap) {
          await tx`
            UPDATE finance_sheet_row_map
            SET last_known_row = ${foundRow}, sheet_name = ${params.actualTabTitle}, updated_at = now()
            WHERE owner_id = ${params.ownerId}::uuid
              AND entity_type = ${params.entityType}
              AND entity_id = ${params.entityId}::uuid
              AND spreadsheet_id = ${params.spreadsheetId};
          `;
        }
        return {
          rowNumber: foundRow,
          source: "fallback_ref_scan",
          lastChecksum: dbMap?.row_checksum ?? null,
          replantedMetadata: replantRes.ok,
        };
      }
    }
  }

  // Lapisan 3: Fallback ke db row_map bila belum ketemu lewat metadata maupun scan
  if (dbMap?.last_known_row) {
    return {
      rowNumber: dbMap.last_known_row,
      source: "db_row_map",
      lastChecksum: dbMap.row_checksum,
      replantedMetadata: false,
    };
  }

  return {
    rowNumber: null,
    source: "new_row",
    lastChecksum: null,
    replantedMetadata: false,
  };
}
