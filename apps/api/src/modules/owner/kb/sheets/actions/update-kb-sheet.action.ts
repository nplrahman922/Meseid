import type { Tx } from "../../../../../db/client";
import { resolveOwnerWorkspaceAuth } from "../../../../../adapters/google-workspace";
import { buildSanitizedSnapshot } from "../helpers/sheet-rows.sanitizer";
import { fetchSheetMatrixExternal } from "../helpers/sheet-fetch.orchestrator";
import { syncSingleSheetSubPersonaLinks } from "../../../personalisasi/sub-personas/helpers/sub-persona-kb-link.helper";
import {
  MAX_HEADER_ROW_INDEX,
  MAX_SYNC_TTL_SECONDS,
  MIN_SYNC_TTL_SECONDS,
  parseJsonbArray,
  toKbSheetSummaryDto,
  type KbSheetSourceRecord,
  type KbSheetSummaryDto,
  type UpdateKbSheetInput,
} from "../kb-sheet.types";

export interface UpdateKbSheetDeps {
  resolveAuth?: typeof resolveOwnerWorkspaceAuth;
  fetchMatrix?: typeof fetchSheetMatrixExternal;
}

/**
 * Memperbarui konfigurasi Live Spreadsheet KB.
 * Jika tab, baris header, atau pilihan kolom berubah, sistem otomatis menarik ulang & menyaring snapshot di luar transaksi DB.
 */
export async function updateKbSheetAction(
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>,
  ownerId: string,
  sheetSourceId: string,
  input: UpdateKbSheetInput,
  deps: UpdateKbSheetDeps = {}
): Promise<KbSheetSummaryDto | null> {
  const resolveAuth = deps.resolveAuth ?? resolveOwnerWorkspaceAuth;

  const existingPack = await runOwnerTx(async (tx) => {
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

    const needsResync =
      (input.sheetName !== undefined && input.sheetName.trim() !== existing.sheet_name) ||
      (input.headerRowIndex !== undefined && input.headerRowIndex !== existing.header_row_index) ||
      input.selectedColumns !== undefined;

    let accessToken: string | undefined;
    if (needsResync && existing.source_mode === "google_drive") {
      const auth = await resolveAuth(tx, ownerId);
      if (!auth.ok || !auth.data) {
        throw new Error(
          auth.errorMessage ||
            "Izin Google Drive belum aktif. Silakan hubungkan ulang Google Drive."
        );
      }
      accessToken = auth.data.accessToken;
    }

    return { existing, needsResync, accessToken };
  });

  if (!existingPack) return null;

  const { existing, needsResync, accessToken } = existingPack;
  const nextTitle = input.title !== undefined ? input.title.trim() : existing.title;
  if (!nextTitle) throw new Error("Judul sumber Live Spreadsheet tidak boleh kosong.");

  const nextCategory =
    input.category !== undefined ? input.category.trim() || "Data Langsung" : existing.category;
  const nextSheetName =
    input.sheetName !== undefined ? input.sheetName.trim() || existing.sheet_name : existing.sheet_name;
  const nextSheetGid =
    input.sheetGid !== undefined ? input.sheetGid : existing.sheet_gid;
  const nextHeaderRowIndex =
    input.headerRowIndex !== undefined
      ? Math.max(1, Math.min(MAX_HEADER_ROW_INDEX, Math.floor(Number(input.headerRowIndex) || 1)))
      : existing.header_row_index;
  const nextSelectedColumns =
    input.selectedColumns !== undefined
      ? input.selectedColumns
      : parseJsonbArray<string>(existing.selected_columns);
  if (!Array.isArray(nextSelectedColumns) || nextSelectedColumns.length === 0) {
    throw new Error("Pilih minimal 1 kolom yang boleh dibaca oleh AI.");
  }

  const nextIsInternal =
    input.isInternal !== undefined ? Boolean(input.isInternal) : existing.is_internal;
  const nextIsActive =
    input.isActive !== undefined ? Boolean(input.isActive) : existing.is_active;
  const nextAiInstructions =
    input.aiInstructions !== undefined
      ? input.aiInstructions?.trim() || null
      : existing.ai_instructions;
  const nextSyncTtl =
    input.syncTtlSeconds !== undefined
      ? Math.max(
          MIN_SYNC_TTL_SECONDS,
          Math.min(MAX_SYNC_TTL_SECONDS, Math.floor(Number(input.syncTtlSeconds) || existing.sync_ttl_seconds))
        )
      : existing.sync_ttl_seconds;

  let availableColumns = parseJsonbArray<string>(existing.available_columns);
  let matchedSelectedColumns = nextSelectedColumns;
  let snapshotRows = parseJsonbArray<Record<string, string>>(existing.snapshot_rows);
  let snapshotText = existing.snapshot_text;
  let rowCount = existing.row_count;
  let syncStatus = existing.sync_status;
  let lastSyncedAt = existing.last_synced_at;
  let lastSyncError = existing.last_sync_error;
  let activeSheetName = nextSheetName;
  let activeSheetGid = nextSheetGid;

  if (needsResync) {
    const fetchMatrix = deps.fetchMatrix ?? fetchSheetMatrixExternal;
    const fetched = await fetchMatrix({
      sourceMode: existing.source_mode,
      spreadsheetId: existing.spreadsheet_id,
      sheetName: nextSheetName,
      sheetGid: nextSheetGid,
      accessToken,
    });
    const sanitized = buildSanitizedSnapshot({
      rawRows: fetched.rawRows,
      headerRowIndex: nextHeaderRowIndex,
      selectedColumns: nextSelectedColumns,
    });
    if (!sanitized.ok) {
      throw new Error(sanitized.errorMessage || "Gagal memperbarui kolom Spreadsheet.");
    }
    availableColumns = sanitized.availableColumns;
    matchedSelectedColumns = sanitized.matchedSelectedColumns;
    snapshotRows = sanitized.snapshotRows;
    snapshotText = sanitized.snapshotText;
    rowCount = sanitized.rowCount;
    syncStatus = "synced";
    lastSyncedAt = new Date().toISOString();
    lastSyncError = null;
    activeSheetName = fetched.activeSheetName;
    activeSheetGid = fetched.activeSheetGid;
  }

  const nextVisibilityScope =
    input.visibilityScope !== undefined
      ? input.visibilityScope === "sub_persona_only"
        ? "sub_persona_only"
        : "root"
      : existing.visibility_scope === "sub_persona_only"
      ? "sub_persona_only"
      : "root";

  const updated = await runOwnerTx(async (tx) => {
    const [row] = await tx<KbSheetSourceRecord[]>`
      UPDATE kb_sheet_sources
      SET category = ${nextCategory},
          title = ${nextTitle},
          sheet_name = ${activeSheetName},
          sheet_gid = ${activeSheetGid},
          header_row_index = ${nextHeaderRowIndex},
          available_columns = ${JSON.stringify(availableColumns)}::text::jsonb,
          selected_columns = ${JSON.stringify(matchedSelectedColumns)}::text::jsonb,
          is_internal = ${nextIsInternal},
          is_active = ${nextIsActive},
          ai_instructions = ${nextAiInstructions},
          sync_ttl_seconds = ${nextSyncTtl},
          row_count = ${rowCount},
          snapshot_rows = ${JSON.stringify(snapshotRows)}::text::jsonb,
          snapshot_text = ${snapshotText},
          sync_status = ${syncStatus},
          last_synced_at = ${lastSyncedAt ? new Date(lastSyncedAt) : null},
          last_sync_error = ${lastSyncError},
          visibility_scope = ${nextVisibilityScope},
          updated_at = now()
      WHERE id = ${sheetSourceId}::uuid AND owner_id = ${ownerId}::uuid
      RETURNING id, owner_id, category, title, source_mode, spreadsheet_id, spreadsheet_url,
                sheet_name, sheet_gid, header_row_index, available_columns, selected_columns,
                is_internal, is_active, visibility_scope, ai_instructions, sync_ttl_seconds, row_count,
                snapshot_rows, snapshot_text, sync_status, last_synced_at, last_sync_error,
                created_at, updated_at;
    `;
    if (!row) return null;
    let subPersonaIds: string[] = [];
    if (Array.isArray(input.subPersonaIds)) {
      subPersonaIds = await syncSingleSheetSubPersonaLinks(
        tx,
        ownerId,
        row.id,
        nextIsInternal,
        input.subPersonaIds
      );
    } else if (nextIsInternal) {
      await tx`
        DELETE FROM sub_persona_sheet_links l
        USING sub_personas sp
        WHERE l.sub_persona_id = sp.id
          AND l.owner_id = ${ownerId}::uuid
          AND l.sheet_source_id = ${row.id}::uuid
          AND sp.parent_persona = 'admin';
      `;
    }
    return { ...row, sub_persona_ids: subPersonaIds };
  });

  return updated ? toKbSheetSummaryDto(updated) : null;
}
