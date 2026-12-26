import type { Tx } from "../../../../../db/client";
import {
  resolveOwnerWorkspaceAuth,
  toUserFriendlyWorkspaceError,
} from "../../../../../adapters/google-workspace";
import { buildSanitizedSnapshot } from "../helpers/sheet-rows.sanitizer";
import { fetchSheetMatrixExternal } from "../helpers/sheet-fetch.orchestrator";
import {
  parseJsonbArray,
  toKbSheetSummaryDto,
  type KbSheetSourceRecord,
  type KbSheetSummaryDto,
} from "../kb-sheet.types";

export interface SyncKbSheetDeps {
  resolveAuth?: typeof resolveOwnerWorkspaceAuth;
  fetchMatrix?: typeof fetchSheetMatrixExternal;
}

/**
 * Memaksa sinkronisasi ulang satu sumber Live Spreadsheet KB.
 * Jika fetch gagal, snapshot valid terakhir tetap dipertahankan (graceful stale fallback)
 * sementara `sync_status` diperbarui menjadi `'error'` dengan pesan ramah pengguna.
 */
export async function syncKbSheetAction(
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>,
  ownerId: string,
  sheetSourceId: string,
  deps: SyncKbSheetDeps = {}
): Promise<{ item: KbSheetSummaryDto; synced: boolean; errorMessage?: string } | null> {
  const resolveAuth = deps.resolveAuth ?? resolveOwnerWorkspaceAuth;

  const loadPack = await runOwnerTx(async (tx) => {
    const [existing] = await tx<KbSheetSourceRecord[]>`
      SELECT id, owner_id, category, title, source_mode, spreadsheet_id, spreadsheet_url,
             sheet_name, sheet_gid, header_row_index, available_columns, selected_columns,
             is_internal, is_active, ai_instructions, sync_ttl_seconds, row_count,
             snapshot_rows, snapshot_text, sync_status, last_synced_at, last_sync_error,
             created_at, updated_at
      FROM kb_sheet_sources
      WHERE id = ${sheetSourceId}::uuid AND owner_id = ${ownerId}::uuid
      LIMIT 1;
    `;
    if (!existing) return null;

    let accessToken: string | undefined;
    let authError: string | undefined;
    if (existing.source_mode === "google_drive") {
      const auth = await resolveAuth(tx, ownerId);
      if (auth.ok && auth.data) {
        accessToken = auth.data.accessToken;
      } else {
        authError =
          auth.errorMessage ||
          "Izin Google Drive belum aktif atau sesi telah berakhir. Hubungkan ulang di menu Kanal.";
      }
    }

    return { existing, accessToken, authError };
  });

  if (!loadPack) return null;

  const { existing, accessToken, authError } = loadPack;
  const fetchMatrix = deps.fetchMatrix ?? fetchSheetMatrixExternal;

  try {
    if (authError) {
      throw new Error(authError);
    }

    const fetched = await fetchMatrix({
      sourceMode: existing.source_mode,
      spreadsheetId: existing.spreadsheet_id,
      sheetName: existing.sheet_name,
      sheetGid: existing.sheet_gid,
      accessToken,
    });

      const existingSelectedColumns = parseJsonbArray<string>(existing.selected_columns);
    const sanitized = buildSanitizedSnapshot({
      rawRows: fetched.rawRows,
      headerRowIndex: existing.header_row_index,
      selectedColumns: existingSelectedColumns,
    });
    if (!sanitized.ok) {
      throw new Error(sanitized.errorMessage || "Kolom terpilih tidak ditemukan pada Spreadsheet.");
    }

    const updated = await runOwnerTx(async (tx) => {
      const [row] = await tx<KbSheetSourceRecord[]>`
        UPDATE kb_sheet_sources
        SET available_columns = ${JSON.stringify(sanitized.availableColumns)}::text::jsonb,
            selected_columns = ${JSON.stringify(sanitized.matchedSelectedColumns)}::text::jsonb,
            row_count = ${sanitized.rowCount},
            snapshot_rows = ${JSON.stringify(sanitized.snapshotRows)}::text::jsonb,
            snapshot_text = ${sanitized.snapshotText},
            sync_status = 'synced',
            last_synced_at = now(),
            last_sync_error = NULL,
            updated_at = now()
        WHERE id = ${sheetSourceId}::uuid AND owner_id = ${ownerId}::uuid
        RETURNING id, owner_id, category, title, source_mode, spreadsheet_id, spreadsheet_url,
                  sheet_name, sheet_gid, header_row_index, available_columns, selected_columns,
                  is_internal, is_active, ai_instructions, sync_ttl_seconds, row_count,
                  snapshot_rows, snapshot_text, sync_status, last_synced_at, last_sync_error,
                  created_at, updated_at;
      `;
      return row!;
    });

    return { item: toKbSheetSummaryDto(updated), synced: true };
  } catch (err: any) {
    const friendlyError = toUserFriendlyWorkspaceError(
      err?.message,
      "Gagal menyinkronkan Spreadsheet. Periksa koneksi dan izin akses file Google Sheets Anda."
    );

    const errored = await runOwnerTx(async (tx) => {
      const [row] = await tx<KbSheetSourceRecord[]>`
        UPDATE kb_sheet_sources
        SET sync_status = 'error',
            last_sync_error = ${friendlyError},
            updated_at = now()
        WHERE id = ${sheetSourceId}::uuid AND owner_id = ${ownerId}::uuid
        RETURNING id, owner_id, category, title, source_mode, spreadsheet_id, spreadsheet_url,
                  sheet_name, sheet_gid, header_row_index, available_columns, selected_columns,
                  is_internal, is_active, ai_instructions, sync_ttl_seconds, row_count,
                  snapshot_rows, snapshot_text, sync_status, last_synced_at, last_sync_error,
                  created_at, updated_at;
      `;
      return row!;
    });

    return {
      item: toKbSheetSummaryDto(errored),
      synced: false,
      errorMessage: friendlyError,
    };
  }
}
