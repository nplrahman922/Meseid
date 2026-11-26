import {
  columnIndexToLetter,
  getSheetValues,
} from "../../../adapters/google-workspace";
import type { FinanceTabBlueprint } from "../sheets/finance-sheets.types";

export interface DynamicHeaderMapResult {
  ok: boolean;
  sheetId: number;
  actualTabTitle: string;
  columnIndexByKey: Record<string, number>;
  columnLetterByKey: Record<string, string>;
  issues: string[];
}

/**
 * Membaca header Row 5 secara dinamis menggunakan `sheetId` numerik (tahan rename tab & geser kolom).
 * Fail-closed bila Row 5 ter-merge (`mergesCount > 0`) atau ada kolom wajib yang hilang/tidak dikenali.
 */
export async function inspectTabHeaderRow(
  accessToken: string,
  spreadsheetId: string,
  tabSpec: FinanceTabBlueprint,
  sheetEntries: Array<{ sheetId: number; title: string; mergesCount: number }>,
  getValuesFn: typeof getSheetValues = getSheetValues
): Promise<DynamicHeaderMapResult> {
  const nonBackup = sheetEntries.filter(
    (s) => !s.title.toLowerCase().includes("_backup_rusak_")
  );
  const matchedTab =
    nonBackup.find((s) => s.title.toLowerCase() === tabSpec.title.toLowerCase()) ||
    nonBackup.find((s) => s.sheetId === tabSpec.sheetId);

  if (!matchedTab) {
    return {
      ok: false,
      sheetId: tabSpec.sheetId,
      actualTabTitle: tabSpec.title,
      columnIndexByKey: {},
      columnLetterByKey: {},
      issues: [`Tab '${tabSpec.title}' (sheetId=${tabSpec.sheetId}) tidak ditemukan.`],
    };
  }

  const issues: string[] = [];
  if (matchedTab.mergesCount > 0) {
    issues.push(
      `Tab '${matchedTab.title}' mengandung ${matchedTab.mergesCount} merged cell yang merusak integritas tabel API.`
    );
  }

  const row5 = await getValuesFn(accessToken, spreadsheetId, `'${matchedTab.title}'!A5:Z5`);
  if (!row5.ok) {
    return {
      ok: false,
      sheetId: matchedTab.sheetId,
      actualTabTitle: matchedTab.title,
      columnIndexByKey: {},
      columnLetterByKey: {},
      issues: [`Gagal membaca header Row 5 di '${matchedTab.title}': ${row5.errorMessage}`],
    };
  }

  const headers = row5.data?.[0] || [];
  const normalizedHeaders = headers.map((h) => h.trim().toLowerCase());
  const columnIndexByKey: Record<string, number> = {};
  const columnLetterByKey: Record<string, string> = {};

  for (const col of tabSpec.columns) {
    const foundIdx = normalizedHeaders.indexOf(col.header.toLowerCase());
    if (foundIdx >= 0) {
      columnIndexByKey[col.key] = foundIdx;
      columnLetterByKey[col.key] = columnIndexToLetter(foundIdx);
    } else if (col.required) {
      issues.push(
        `Kolom wajib '${col.header}' hilang atau berubah nama pada Row 5 tab '${matchedTab.title}'.`
      );
    }
  }

  return {
    ok: issues.length === 0,
    sheetId: matchedTab.sheetId,
    actualTabTitle: matchedTab.title,
    columnIndexByKey,
    columnLetterByKey,
    issues,
  };
}
