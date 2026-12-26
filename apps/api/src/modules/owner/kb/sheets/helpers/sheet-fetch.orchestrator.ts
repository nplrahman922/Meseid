import {
  fetchPublicGoogleSheetCsv,
  getSheetValues,
  getSpreadsheetMetadata,
  toUserFriendlyWorkspaceError,
} from "../../../../../adapters/google-workspace";
import type { KbSheetSourceMode } from "../kb-sheet.types";

export interface FetchedSheetMatrix {
  spreadsheetTitle: string;
  availableSheets: Array<{ title: string; gid: string | null }>;
  activeSheetName: string;
  activeSheetGid: string | null;
  rawRows: string[][];
}

export interface FetchSheetMatrixParams {
  sourceMode: KbSheetSourceMode;
  spreadsheetId: string;
  sheetName?: string;
  sheetGid?: string | null;
  accessToken?: string;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}

function escapeSheetTabName(sheetName: string): string {
  return `'${sheetName.replace(/'/g, "''")}'`;
}

/**
 * Mengambil matriks sel mentah dari Google Sheets (mode OAuth `google_drive` maupun `public_url`).
 * WAJIB dijalankan di luar transaksi PostgreSQL (Non-Blocking DB Transaction invariant).
 */
export async function fetchSheetMatrixExternal(
  params: FetchSheetMatrixParams
): Promise<FetchedSheetMatrix> {
  if (params.sourceMode === "public_url") {
    const csvRes = await fetchPublicGoogleSheetCsv({
      spreadsheetId: params.spreadsheetId,
      sheetName: params.sheetName,
      gid: params.sheetGid,
      timeoutMs: params.timeoutMs,
      fetchFn: params.fetchFn,
    });

    if (!csvRes.ok || !csvRes.data) {
      throw new Error(
        csvRes.errorMessage || "Gagal membaca Google Sheets publik. Periksa izin berbagi tautan."
      );
    }

    const activeSheetName = params.sheetName?.trim() || "Sheet1";
    const activeSheetGid = params.sheetGid?.trim() || null;
    return {
      spreadsheetTitle: activeSheetName,
      availableSheets: [{ title: activeSheetName, gid: activeSheetGid }],
      activeSheetName,
      activeSheetGid,
      rawRows: csvRes.data,
    };
  }

  // Mode: google_drive (OAuth drive.file via Google Sheets API v4)
  if (!params.accessToken) {
    throw new Error(
      "Izin Google Drive belum aktif. Silakan hubungkan Google Drive terlebih dahulu melalui menu Kanal atau Dokumen."
    );
  }

  const metaRes = await getSpreadsheetMetadata(params.accessToken, params.spreadsheetId);
  if (!metaRes.ok || !metaRes.data) {
    throw new Error(
      toUserFriendlyWorkspaceError(
        metaRes.errorMessage,
        "Spreadsheet tidak dapat diakses di Google Drive. Pastikan file dipilih lewat Google Picker atau dibuat melalui Meseid."
      )
    );
  }

  const availableSheets = metaRes.data.sheets.map((s) => ({
    title: s.title,
    gid: typeof s.sheetId === "number" ? String(s.sheetId) : null,
  }));

  if (availableSheets.length === 0) {
    throw new Error("Spreadsheet tidak memiliki tab lembar kerja yang dapat dibaca.");
  }

  const requestedName = params.sheetName?.trim();
  const requestedGid = params.sheetGid?.trim();
  const selectedTab =
    (requestedName
      ? availableSheets.find((s) => s.title.toLowerCase() === requestedName.toLowerCase())
      : undefined) ||
    (requestedGid ? availableSheets.find((s) => s.gid === requestedGid) : undefined) ||
    availableSheets[0]!;

  const range = `${escapeSheetTabName(selectedTab.title)}!A1:AZ1200`;
  const valuesRes = await getSheetValues(params.accessToken, params.spreadsheetId, range);
  if (!valuesRes.ok || !valuesRes.data) {
    throw new Error(
      toUserFriendlyWorkspaceError(
        valuesRes.errorMessage,
        `Gagal membaca isi tab '${selectedTab.title}' dari Google Sheets.`
      )
    );
  }

  return {
    spreadsheetTitle: metaRes.data.title || selectedTab.title,
    availableSheets,
    activeSheetName: selectedTab.title,
    activeSheetGid: selectedTab.gid,
    rawRows: valuesRes.data,
  };
}
