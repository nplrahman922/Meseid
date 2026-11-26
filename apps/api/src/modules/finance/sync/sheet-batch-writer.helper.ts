import type { Tx } from "../../../db/client";
import {
  batchUpdateSheetValues,
  buildCreateRowDeveloperMetadataRequest,
  executeSpreadsheetBatchUpdate,
  getSheetValues,
  getSpreadsheetMetadata,
} from "../../../adapters/google-workspace";
import type { FinanceTabBlueprint } from "../sheets/finance-sheets.types";
import { inspectTabHeaderRow } from "../tracking/dynamic-header-mapper";
import { computeFinanceRowChecksum } from "../tracking/row-checksum.guard";
import type { RowTrackingEntityType } from "../tracking/row-resolver.service";
import type { RowFormulaBuilder, SheetRowWriterDeps } from "./sheet-row-writer";

export interface BatchRowItem {
  entityId: string;
  journalId?: string | null;
  refCode?: string | null;
  txDate?: string | null;
  valuesByKey: Record<string, string | number | null>;
}

/**
 * Menulis banyak baris baru sekaligus ke 1 tab Google Sheets hanya dalam 1 Read + 1 BatchUpdate Values
 * + 1 BatchUpdate Metadata (+ upsert DB `finance_sheet_row_map`) agar terhindar dari kuota 60 req/menit Google Sheets API.
 */
export async function appendTrackedRowsBatch(
  tx: Tx,
  accessToken: string,
  params: {
    ownerId: string;
    spreadsheetId: string;
    tabSpec: FinanceTabBlueprint;
    entityType: RowTrackingEntityType;
    items: BatchRowItem[];
    formulaBuilder?: RowFormulaBuilder;
    cachedSsMeta?: {
      spreadsheetId: string;
      title: string;
      locale?: string;
      sheets: Array<{ sheetId: number; title: string; mergesCount: number }>;
    };
  },
  deps: SheetRowWriterDeps = {}
): Promise<{ writtenCount: number }> {
  if (params.items.length === 0) return { writtenCount: 0 };

  const getMetaFn = deps.getSpreadsheetMeta ?? getSpreadsheetMetadata;
  const getValuesFn = deps.getValues ?? getSheetValues;
  const batchValuesFn = deps.batchUpdateValues ?? batchUpdateSheetValues;
  const batchSheetFn = deps.batchUpdateSheet ?? executeSpreadsheetBatchUpdate;

  let ssData = params.cachedSsMeta;
  if (!ssData) {
    const ssMeta = await getMetaFn(accessToken, params.spreadsheetId);
    if (!ssMeta.ok || !ssMeta.data) return { writtenCount: 0 };
    ssData = ssMeta.data;
  }

  const headerMap = await inspectTabHeaderRow(
    accessToken,
    params.spreadsheetId,
    params.tabSpec,
    ssData.sheets,
    getValuesFn
  );
  if (!headerMap.ok) return { writtenCount: 0 };

  const refColKey = params.tabSpec.columns[0]?.key || "ref_code";
  const scanLetter = headerMap.columnLetterByKey["tx_date"] || headerMap.columnLetterByKey[refColKey] || "A";
  const existingCol = await getValuesFn(
    accessToken,
    params.spreadsheetId,
    `'${headerMap.actualTabTitle}'!${scanLetter}6:${scanLetter}500`
  );
  const existingRows = existingCol.data || [];
  let lastNonEmpty = -1;
  for (let i = existingRows.length - 1; i >= 0; i--) {
    if ((existingRows[i]?.[0] || "").trim() !== "") {
      lastNonEmpty = i;
      break;
    }
  }
  const startRow = 6 + (lastNonEmpty + 1);

  const inputColumns = params.tabSpec.columns.filter(
    (c) => !c.isFormula && headerMap.columnIndexByKey[c.key] !== undefined
  );

  // Gunakan rentang 2D matriks kontigu A..lastCol agar ratusan baris masuk hanya dalam 1 range request
  const orderedCols = params.tabSpec.columns
    .filter((c) => headerMap.columnIndexByKey[c.key] !== undefined)
    .sort((a, b) => headerMap.columnIndexByKey[a.key] - headerMap.columnIndexByKey[b.key]);

  const maxColIdx = orderedCols.reduce(
    (m, c) => Math.max(m, headerMap.columnIndexByKey[c.key]),
    0
  );
  const lastLetter =
    orderedCols.length > 0
      ? headerMap.columnLetterByKey[orderedCols[orderedCols.length - 1]!.key]
      : "A";

  const matrixRows: any[][] = [];
  const metaRequests: any[] = [];
  const rowMapRecords: Array<{
    entityId: string;
    journalId: string | null;
    refCode: string | null;
    rowNum: number;
    checksum: string;
  }> = [];

  for (let idx = 0; idx < params.items.length; idx++) {
    const item = params.items[idx]!;
    const targetRow = startRow + idx;
    const rowArr: any[] = Array(maxColIdx + 1).fill("");

    for (const c of inputColumns) {
      const colIdx = headerMap.columnIndexByKey[c.key]!;
      rowArr[colIdx] = item.valuesByKey[c.key] ?? "";
    }
    if (params.formulaBuilder) {
      for (const f of params.formulaBuilder(targetRow, headerMap.columnLetterByKey, ssData.locale)) {
        const colIdx = headerMap.columnIndexByKey[f.colKey];
        if (colIdx !== undefined) rowArr[colIdx] = f.formula;
      }
    }

    matrixRows.push(rowArr);
    metaRequests.push(
      buildCreateRowDeveloperMetadataRequest(headerMap.sheetId, targetRow - 1, item.entityId)
    );
    const inputVals = inputColumns.map((c) => item.valuesByKey[c.key] ?? "");
    rowMapRecords.push({
      entityId: item.entityId,
      journalId: item.journalId ?? null,
      refCode: item.refCode ?? null,
      rowNum: targetRow,
      checksum: computeFinanceRowChecksum(inputVals),
    });
  }

  const endRow = startRow + matrixRows.length - 1;
  const valRes = await batchValuesFn(accessToken, params.spreadsheetId, [
    { range: `'${headerMap.actualTabTitle}'!A${startRow}:${lastLetter}${endRow}`, values: matrixRows },
  ]);
  if (!valRes.ok) return { writtenCount: 0 };

  if (metaRequests.length > 0) {
    await batchSheetFn(accessToken, params.spreadsheetId, metaRequests).catch(() => {});
  }

  for (const rm of rowMapRecords) {
    await tx`
      INSERT INTO finance_sheet_row_map (
        owner_id, entity_type, entity_id, journal_id, ref_code,
        spreadsheet_id, sheet_id, sheet_name, last_known_row, row_checksum
      )
      VALUES (
        ${params.ownerId}::uuid,
        ${params.entityType},
        ${rm.entityId}::uuid,
        ${rm.journalId}::uuid,
        ${rm.refCode},
        ${params.spreadsheetId},
        ${headerMap.sheetId},
        ${headerMap.actualTabTitle},
        ${rm.rowNum},
        ${rm.checksum}
      )
      ON CONFLICT (owner_id, entity_type, entity_id, spreadsheet_id, sheet_name) DO UPDATE
      SET last_known_row = EXCLUDED.last_known_row,
          ref_code = COALESCE(EXCLUDED.ref_code, finance_sheet_row_map.ref_code),
          row_checksum = EXCLUDED.row_checksum,
          updated_at = now();
    `;
  }

  return { writtenCount: rowMapRecords.length };
}
