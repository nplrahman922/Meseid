import type { Tx } from "../../../../../db/client";
import { resolveOwnerWorkspaceAuth } from "../../../../../adapters/google-workspace";
import { parseGoogleSpreadsheetInput } from "../helpers/spreadsheet-url.parser";
import { extractNormalizedTable } from "../helpers/sheet-rows.sanitizer";
import { fetchSheetMatrixExternal } from "../helpers/sheet-fetch.orchestrator";
import {
  MAX_HEADER_ROW_INDEX,
  type InspectKbSheetInput,
  type InspectKbSheetResult,
} from "../kb-sheet.types";

export interface InspectKbSheetDeps {
  resolveAuth?: typeof resolveOwnerWorkspaceAuth;
  fetchMatrix?: typeof fetchSheetMatrixExternal;
}

/**
 * Memeriksa pratinjau Google Sheets sebelum ditautkan ke KB:
 * mengembalikan daftar tab, header kolom (berdasarkan headerRowIndex), dan maks. 5 baris contoh.
 * Panggilan Google API dijalankan sepenuhnya di luar transaksi PostgreSQL.
 */
export async function inspectKbSheetAction(
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>,
  ownerId: string,
  input: InspectKbSheetInput,
  deps: InspectKbSheetDeps = {}
): Promise<InspectKbSheetResult> {
  const parsedRef = parseGoogleSpreadsheetInput(input.spreadsheetUrlOrId);
  const headerRowIndex = Math.max(
    1,
    Math.min(MAX_HEADER_ROW_INDEX, Math.floor(Number(input.headerRowIndex) || 1))
  );

  let accessToken: string | undefined;
  if (input.sourceMode === "google_drive") {
    const resolveAuth = deps.resolveAuth ?? resolveOwnerWorkspaceAuth;
    const auth = await runOwnerTx((tx) => resolveAuth(tx, ownerId));
    if (!auth.ok || !auth.data) {
      throw new Error(
        auth.errorMessage ||
          "Izin Google Drive belum aktif. Silakan hubungkan Google Drive terlebih dahulu."
      );
    }
    accessToken = auth.data.accessToken;
  }

  const fetchMatrix = deps.fetchMatrix ?? fetchSheetMatrixExternal;
  const fetched = await fetchMatrix({
    sourceMode: input.sourceMode,
    spreadsheetId: parsedRef.spreadsheetId,
    sheetName: input.sheetName?.trim() || undefined,
    sheetGid: input.sheetGid?.trim() || parsedRef.gid,
    accessToken,
  });

  const { headers, rows } = extractNormalizedTable(fetched.rawRows, headerRowIndex);
  if (headers.length === 0) {
    throw new Error(
      `Baris header ke-${headerRowIndex} pada tab '${fetched.activeSheetName}' kosong. Coba pilih baris header lain atau isi judul kolom terlebih dahulu.`
    );
  }

  return {
    spreadsheetId: parsedRef.spreadsheetId,
    spreadsheetTitle: fetched.spreadsheetTitle,
    spreadsheetUrl: parsedRef.canonicalUrl,
    sheets: fetched.availableSheets,
    activeSheetName: fetched.activeSheetName,
    activeSheetGid: fetched.activeSheetGid,
    headerRowIndex,
    headers,
    previewRows: rows.slice(0, 5),
    totalValidRows: rows.length,
  };
}
