import type { Tx } from "../../../db/client";
import {
  batchUpdateSheetValues,
  buildCreateRowDeveloperMetadataRequest,
  buildDeleteDimensionRequest,
  buildInsertDimensionRequest,
  executeSpreadsheetBatchUpdate,
  getSheetValues,
  getSpreadsheetMetadata,
  searchRowDeveloperMetadata,
} from "../../../adapters/google-workspace";
import type { FinanceTabBlueprint } from "../sheets/finance-sheets.types";
import { inspectTabHeaderRow } from "../tracking/dynamic-header-mapper";
import { computeFinanceRowChecksum, verifyRowChecksumMatch } from "../tracking/row-checksum.guard";
import { resolveTrackedSheetRow, type RowTrackingEntityType } from "../tracking/row-resolver.service";

export type RowFormulaBuilder = (
  rowNumber: number,
  colLetterByKey: Record<string, string>,
  locale?: string
) => Array<{ colKey: string; formula: string }>;

export interface WriteTrackedRowParams {
  ownerId: string;
  spreadsheetId: string;
  tabSpec: FinanceTabBlueprint;
  entityType: RowTrackingEntityType;
  entityId: string;
  journalId?: string | null;
  refCode?: string | null;
  txDate?: string | null;
  valuesByKey: Record<string, string | number | null>;
  formulaBuilder?: RowFormulaBuilder;
  forceOverwrite?: boolean;
}

export interface SheetRowWriterDeps {
  getSpreadsheetMeta?: typeof getSpreadsheetMetadata;
  getValues?: typeof getSheetValues;
  batchUpdateValues?: typeof batchUpdateSheetValues;
  batchUpdateSheet?: typeof executeSpreadsheetBatchUpdate;
  searchMetadata?: typeof searchRowDeveloperMetadata;
}

export interface WriteTrackedRowOutcome {
  status: "written" | "checksum_conflict" | "schema_corrupted";
  rowNumber?: number;
  checksum?: string;
  issues?: string[];
  snapshotValues?: string[];
}

/**
 * Menulis/memperbarui 1 baris terlacak di Google Sheets (Dynamic Row 5, Checksum Guard,
 * Partial Patch kolom non-formula, serta sisip baris backdated + DeveloperMetadata).
 */
export async function writeTrackedTabRow(
  tx: Tx,
  accessToken: string,
  params: WriteTrackedRowParams,
  deps: SheetRowWriterDeps = {}
): Promise<WriteTrackedRowOutcome> {
  const getMetaFn = deps.getSpreadsheetMeta ?? getSpreadsheetMetadata;
  const getValuesFn = deps.getValues ?? getSheetValues;
  const batchValuesFn = deps.batchUpdateValues ?? batchUpdateSheetValues;
  const batchSheetFn = deps.batchUpdateSheet ?? executeSpreadsheetBatchUpdate;

  const ssMeta = await getMetaFn(accessToken, params.spreadsheetId);
  if (!ssMeta.ok || !ssMeta.data) {
    return { status: "schema_corrupted", issues: [ssMeta.errorMessage || "Spreadsheet tidak terbaca."] };
  }

  const headerMap = await inspectTabHeaderRow(
    accessToken,
    params.spreadsheetId,
    params.tabSpec,
    ssMeta.data.sheets,
    getValuesFn
  );
  if (!headerMap.ok) {
    return { status: "schema_corrupted", issues: headerMap.issues };
  }

  const refColKey = params.tabSpec.columns[0]?.key || "ref_code";
  const refColumnIndex = headerMap.columnIndexByKey[refColKey] ?? 0;

  const resolved = await resolveTrackedSheetRow(
    tx,
    accessToken,
    {
      ownerId: params.ownerId,
      entityType: params.entityType,
      entityId: params.entityId,
      refCode: params.refCode,
      spreadsheetId: params.spreadsheetId,
      sheetId: headerMap.sheetId,
      actualTabTitle: headerMap.actualTabTitle,
      refColumnIndex,
    },
    {
      getValues: getValuesFn,
      batchUpdate: batchSheetFn,
      searchMetadata: deps.searchMetadata,
    }
  );

  const inputColumns = params.tabSpec.columns.filter(
    (c) => !c.isFormula && headerMap.columnIndexByKey[c.key] !== undefined
  );
  const inputColumnIndices = inputColumns.map((c) => headerMap.columnIndexByKey[c.key]);
  const newInputValues = inputColumns.map((c) => params.valuesByKey[c.key] ?? "");
  const nextChecksum = computeFinanceRowChecksum(newInputValues);

  let targetRow = resolved.rowNumber;
  let isNewRow = false;

  if (targetRow !== null && !params.forceOverwrite && resolved.lastChecksum) {
    const existingRowRes = await getValuesFn(
      accessToken,
      params.spreadsheetId,
      `'${headerMap.actualTabTitle}'!A${targetRow}:Z${targetRow}`
    );
    const actualCells = existingRowRes.data?.[0] || [];
    const check = verifyRowChecksumMatch(resolved.lastChecksum, actualCells, inputColumnIndices);
    if (!check.matched) {
      return {
        status: "checksum_conflict",
        rowNumber: targetRow,
        checksum: check.actualChecksum,
        snapshotValues: check.snapshotValues,
        issues: ["Nilai sel diubah manual di Google Sheets sehingga tidak cocok dengan checksum DB."],
      };
    }
  }

  if (targetRow === null) {
    isNewRow = true;
    const dateColIdx = headerMap.columnIndexByKey["tx_date"];
    const dateColLetter = headerMap.columnLetterByKey["tx_date"];
    const refLetter = headerMap.columnLetterByKey[refColKey] || "A";
    const scanColLetter = dateColLetter || refLetter;
    const existingCol = await getValuesFn(
      accessToken,
      params.spreadsheetId,
      `'${headerMap.actualTabTitle}'!${scanColLetter}6:${scanColLetter}500`
    );
    const existingRows = existingCol.data || [];
    let lastNonEmpty = -1;
    for (let i = existingRows.length - 1; i >= 0; i--) {
      if ((existingRows[i]?.[0] || "").trim() !== "") {
        lastNonEmpty = i;
        break;
      }
    }
    targetRow = 6 + (lastNonEmpty + 1);

    // Backdated insert apabila tanggal transaksi lebih awal dari baris sebelumnya
    if (params.txDate && dateColIdx !== undefined) {
      const activeSlice = existingRows.slice(0, lastNonEmpty + 1);
      const insertOffset = activeSlice.findIndex((r) => {
        const cellDate = (r[0] || "").trim();
        return /^\d{4}-\d{2}-\d{2}$/.test(cellDate) && params.txDate! < cellDate;
      });
      if (insertOffset >= 0) {
        targetRow = 6 + insertOffset;
        await batchSheetFn(accessToken, params.spreadsheetId, [
          buildInsertDimensionRequest(headerMap.sheetId, targetRow - 1, targetRow, false),
        ]);
        await tx`
          UPDATE finance_sheet_row_map
          SET last_known_row = last_known_row + 1, updated_at = now()
          WHERE owner_id = ${params.ownerId}::uuid
            AND spreadsheet_id = ${params.spreadsheetId}
            AND sheet_id = ${headerMap.sheetId}
            AND last_known_row >= ${targetRow};
        `;
      }
    }
  }

  // Tulis hanya sel kolom input yang terpetakan (Jalur 1 & baris baru) -> rumus aman kecuali refresh diminta
  const updates: Array<{ range: string; values: Array<Array<string | number | boolean | null>> }> =
    inputColumns.map((c) => ({
      range: `'${headerMap.actualTabTitle}'!${headerMap.columnLetterByKey[c.key]}${targetRow}`,
      values: [[params.valuesByKey[c.key] ?? ""]],
    }));

  if ((isNewRow || params.forceOverwrite) && params.formulaBuilder) {
    for (const f of params.formulaBuilder(targetRow, headerMap.columnLetterByKey, ssMeta.data.locale)) {
      const letter = headerMap.columnLetterByKey[f.colKey];
      if (letter) {
        updates.push({
          range: `'${headerMap.actualTabTitle}'!${letter}${targetRow}`,
          values: [[f.formula]],
        });
      }
    }
  }

  if (updates.length > 0) {
    const valRes = await batchValuesFn(accessToken, params.spreadsheetId, updates);
    if (!valRes.ok) {
      return { status: "schema_corrupted", issues: [valRes.errorMessage || "Gagal menulis nilai baris."] };
    }
  }

  if (isNewRow) {
    await batchSheetFn(accessToken, params.spreadsheetId, [
      buildCreateRowDeveloperMetadataRequest(headerMap.sheetId, targetRow - 1, params.entityId),
    ]);
  }

  await tx`
    INSERT INTO finance_sheet_row_map (
      owner_id, entity_type, entity_id, journal_id, ref_code,
      spreadsheet_id, sheet_id, sheet_name, last_known_row, row_checksum
    )
    VALUES (
      ${params.ownerId}::uuid,
      ${params.entityType},
      ${params.entityId}::uuid,
      ${params.journalId ?? null}::uuid,
      ${params.refCode ?? null},
      ${params.spreadsheetId},
      ${headerMap.sheetId},
      ${headerMap.actualTabTitle},
      ${targetRow},
      ${nextChecksum}
    )
    ON CONFLICT (owner_id, entity_type, entity_id, spreadsheet_id, sheet_name) DO UPDATE
    SET last_known_row = EXCLUDED.last_known_row,
        ref_code = COALESCE(EXCLUDED.ref_code, finance_sheet_row_map.ref_code),
        row_checksum = EXCLUDED.row_checksum,
        updated_at = now();
  `;

  return { status: "written", rowNumber: targetRow, checksum: nextChecksum };
}

/**
 * Menghapus baris fisik R dengan `DeleteDimensionRequest` + langsung memperbaiki rumus baris
 * berikutnya (R+1 -> R baru) agar bebas `#REF!` (TC-MCP-35).
 */
export async function deleteTrackedSheetRowAntiRef(
  tx: Tx,
  accessToken: string,
  params: {
    ownerId: string;
    spreadsheetId: string;
    tabSpec: FinanceTabBlueprint;
    entityType: RowTrackingEntityType;
    entityId: string;
    refCode?: string | null;
    formulaBuilder?: RowFormulaBuilder;
  },
  deps: SheetRowWriterDeps = {}
): Promise<{ deletedRow: number | null; fixedFormulaRow: number | null }> {
  const getMetaFn = deps.getSpreadsheetMeta ?? getSpreadsheetMetadata;
  const getValuesFn = deps.getValues ?? getSheetValues;
  const batchValuesFn = deps.batchUpdateValues ?? batchUpdateSheetValues;
  const batchSheetFn = deps.batchUpdateSheet ?? executeSpreadsheetBatchUpdate;

  const ssMeta = await getMetaFn(accessToken, params.spreadsheetId);
  if (!ssMeta.ok || !ssMeta.data) return { deletedRow: null, fixedFormulaRow: null };

  const headerMap = await inspectTabHeaderRow(
    accessToken,
    params.spreadsheetId,
    params.tabSpec,
    ssMeta.data.sheets,
    getValuesFn
  );
  if (!headerMap.ok) return { deletedRow: null, fixedFormulaRow: null };

  const refColKey = params.tabSpec.columns[0]?.key || "ref_code";
  const resolved = await resolveTrackedSheetRow(
    tx,
    accessToken,
    {
      ownerId: params.ownerId,
      entityType: params.entityType,
      entityId: params.entityId,
      refCode: params.refCode,
      spreadsheetId: params.spreadsheetId,
      sheetId: headerMap.sheetId,
      actualTabTitle: headerMap.actualTabTitle,
      refColumnIndex: headerMap.columnIndexByKey[refColKey] ?? 0,
    },
    {
      getValues: getValuesFn,
      batchUpdate: batchSheetFn,
      searchMetadata: deps.searchMetadata,
    }
  );

  if (resolved.rowNumber === null || resolved.rowNumber < 6) {
    return { deletedRow: null, fixedFormulaRow: null };
  }
  const r = resolved.rowNumber;

  await batchSheetFn(accessToken, params.spreadsheetId, [
    buildDeleteDimensionRequest(headerMap.sheetId, r - 1, r),
  ]);

  await tx`
    DELETE FROM finance_sheet_row_map
    WHERE owner_id = ${params.ownerId}::uuid
      AND entity_type = ${params.entityType}
      AND entity_id = ${params.entityId}::uuid
      AND spreadsheet_id = ${params.spreadsheetId};
  `;

  await tx`
    UPDATE finance_sheet_row_map
    SET last_known_row = last_known_row - 1, updated_at = now()
    WHERE owner_id = ${params.ownerId}::uuid
      AND spreadsheet_id = ${params.spreadsheetId}
      AND sheet_id = ${headerMap.sheetId}
      AND last_known_row > ${r};
  `;

  // Periksa apakah masih ada baris di posisi r yang sekarang bergeser dari r+1 -> pulihkan rumusnya
  let fixedFormulaRow: number | null = null;
  if (params.formulaBuilder) {
    const firstCol = headerMap.columnLetterByKey[refColKey] || "A";
    const nextCell = await getValuesFn(
      accessToken,
      params.spreadsheetId,
      `'${headerMap.actualTabTitle}'!${firstCol}${r}:${firstCol}${r}`
    );
    if ((nextCell.data?.[0]?.[0] || "").trim() !== "") {
      const formulaPatches = params.formulaBuilder(r, headerMap.columnLetterByKey, ssMeta.data.locale)
        .map((f) => ({
          range: `'${headerMap.actualTabTitle}'!${headerMap.columnLetterByKey[f.colKey]}${r}`,
          values: [[f.formula]],
        }))
        .filter((p) => !p.range.includes("undefined"));

      if (formulaPatches.length > 0) {
        await batchValuesFn(accessToken, params.spreadsheetId, formulaPatches);
        fixedFormulaRow = r;
      }
    }
  }

  return { deletedRow: r, fixedFormulaRow };
}
