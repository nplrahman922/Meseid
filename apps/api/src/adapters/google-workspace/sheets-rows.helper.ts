import {
  buildNamedRangeRequests,
  buildProtectedRangeRequests,
} from "./sheets-batch.client";
import { buildTabStylingRequests } from "./sheets-styler.helper";
import type { SheetTabInitSpec } from "./google-workspace.types";

/**
 * Mengonversi indeks kolom berbasis-0 (0 -> 'A', 25 -> 'Z', 26 -> 'AA') menjadi huruf kolom A1.
 */
export function columnIndexToLetter(index: number): string {
  let n = index;
  let letters = "";
  while (n >= 0) {
    letters = String.fromCharCode((n % 26) + 65) + letters;
    n = Math.floor(n / 26) - 1;
  }
  return letters;
}

export function buildInsertDimensionRequest(
  sheetId: number,
  startIndex: number,
  endIndex: number,
  inheritFromBefore = false
) {
  return {
    insertDimension: {
      range: {
        sheetId,
        dimension: "ROWS",
        startIndex,
        endIndex,
      },
      inheritFromBefore,
    },
  };
}

export function buildDeleteDimensionRequest(
  sheetId: number,
  startIndex: number,
  endIndex: number
) {
  return {
    deleteDimension: {
      range: {
        sheetId,
        dimension: "ROWS",
        startIndex,
        endIndex,
      },
    },
  };
}

export function buildCreateRowDeveloperMetadataRequest(
  sheetId: number,
  rowIndexZeroBased: number,
  entityId: string
) {
  return {
    createDeveloperMetadata: {
      developerMetadata: {
        metadataKey: "meseid_entity_id",
        metadataValue: entityId,
        visibility: "DOCUMENT",
        location: {
          dimensionRange: {
            sheetId,
            dimension: "ROWS",
            startIndex: rowIndexZeroBased,
            endIndex: rowIndexZeroBased + 1,
          },
        },
      },
    },
  };
}

export function buildRenameSheetTabRequest(sheetId: number, newTitle: string) {
  return {
    updateSheetProperties: {
      properties: { sheetId, title: newTitle },
      fields: "title",
    },
  };
}

export function buildRebuildTabRequests(tab: SheetTabInitSpec): any[] {
  const requests: any[] = [
    {
      addSheet: {
        properties: {
          sheetId: tab.sheetId,
          title: tab.title,
          gridProperties: {
            frozenRowCount: tab.frozenRows ?? 5,
            rowCount: 500,
            columnCount: 20,
          },
        },
      },
    },
    {
      updateCells: {
        start: { sheetId: tab.sheetId, rowIndex: 0, columnIndex: 0 },
        rows: [
          { values: [{ userEnteredValue: { stringValue: tab.bannerTitle } }] },
          { values: [{ userEnteredValue: { stringValue: tab.bannerSubtitle } }] },
          { values: [] },
          { values: [] },
          {
            values: tab.headerRowValues.map((h) => ({
              userEnteredValue: { stringValue: h },
            })),
          },
        ],
        fields: "userEnteredValue",
      },
    },
  ];

  if (tab.protectedRanges?.length) {
    requests.push(...buildProtectedRangeRequests(tab.protectedRanges));
  }
  if (tab.namedRanges?.length) {
    requests.push(...buildNamedRangeRequests(tab.namedRanges));
  }
  requests.push(...buildTabStylingRequests(tab));
  return requests;
}
