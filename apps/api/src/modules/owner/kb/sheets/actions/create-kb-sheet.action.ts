import type { Tx } from "../../../../../db/client";
import { resolveOwnerWorkspaceAuth } from "../../../../../adapters/google-workspace";
import { getOwnerSubscriptionTierAction } from "../../../personalisasi/presets/actions/get-owner-subscription-tier.action";
import { syncSingleSheetSubPersonaLinks } from "../../../personalisasi/sub-personas/helpers/sub-persona-kb-link.helper";
import { parseGoogleSpreadsheetInput } from "../helpers/spreadsheet-url.parser";
import { buildSanitizedSnapshot } from "../helpers/sheet-rows.sanitizer";
import { fetchSheetMatrixExternal } from "../helpers/sheet-fetch.orchestrator";
import {
  DEFAULT_SYNC_TTL_SECONDS,
  FREE_MAX_LIVE_SHEETS,
  MAX_HEADER_ROW_INDEX,
  MAX_SYNC_TTL_SECONDS,
  MIN_SYNC_TTL_SECONDS,
  PRO_MAX_LIVE_SHEETS,
  toKbSheetSummaryDto,
  type CreateKbSheetInput,
  type KbSheetSourceRecord,
  type KbSheetSummaryDto,
} from "../kb-sheet.types";

export interface CreateKbSheetDeps {
  resolveAuth?: typeof resolveOwnerWorkspaceAuth;
  fetchMatrix?: typeof fetchSheetMatrixExternal;
}

/**
 * Menautkan sumber Live Spreadsheet baru ke Knowledge Base & menjalankan sinkronisasi awal.
 * Cek kuota & auth di transaksi singkat -> fetch Google API di luar transaksi -> simpan snapshot.
 */
export async function createKbSheetAction(
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>,
  ownerId: string,
  input: CreateKbSheetInput,
  deps: CreateKbSheetDeps = {}
): Promise<KbSheetSummaryDto> {
  const title = (input.title || "").trim();
  if (!title) throw new Error("Judul sumber Live Spreadsheet wajib diisi.");
  if (!Array.isArray(input.selectedColumns) || input.selectedColumns.length === 0) {
    throw new Error("Pilih minimal 1 kolom yang boleh dibaca oleh AI.");
  }

  const parsedRef = parseGoogleSpreadsheetInput(input.spreadsheetUrlOrId);
  const headerRowIndex = Math.max(
    1,
    Math.min(MAX_HEADER_ROW_INDEX, Math.floor(Number(input.headerRowIndex) || 1))
  );
  const syncTtlSeconds = Math.max(
    MIN_SYNC_TTL_SECONDS,
    Math.min(MAX_SYNC_TTL_SECONDS, Math.floor(Number(input.syncTtlSeconds) || DEFAULT_SYNC_TTL_SECONDS))
  );

  // 1. Cek kuota paket + resolve token Google Drive dalam transaksi singkat
  const resolveAuth = deps.resolveAuth ?? resolveOwnerWorkspaceAuth;
  const preCheck = await runOwnerTx(async (tx) => {
    const [countRow] = await tx<{ total: string }[]>`
      SELECT COUNT(*)::text AS total FROM kb_sheet_sources WHERE owner_id = ${ownerId}::uuid;
    `;
    const subTier = await getOwnerSubscriptionTierAction(tx, ownerId);
    const limit = subTier.is_pro ? PRO_MAX_LIVE_SHEETS : FREE_MAX_LIVE_SHEETS;
    const used = Number(countRow?.total || 0);
    if (used >= limit) {
      throw new Error(
        `Batas maksimal Live Spreadsheet tercapai (${used}/${limit} sumber pada paket ${subTier.is_pro ? "Pro" : "Gratis"}).`
      );
    }

    let accessToken: string | undefined;
    if (input.sourceMode === "google_drive") {
      const auth = await resolveAuth(tx, ownerId);
      if (!auth.ok || !auth.data) {
        throw new Error(
          auth.errorMessage ||
            "Izin Google Drive belum aktif. Silakan hubungkan Google Drive terlebih dahulu."
        );
      }
      accessToken = auth.data.accessToken;
    }

    return { accessToken };
  });

  // 2. Fetch Google Sheets sepenuhnya di luar transaksi DB
  const fetchMatrix = deps.fetchMatrix ?? fetchSheetMatrixExternal;
  const fetched = await fetchMatrix({
    sourceMode: input.sourceMode,
    spreadsheetId: parsedRef.spreadsheetId,
    sheetName: input.sheetName?.trim() || undefined,
    sheetGid: input.sheetGid?.trim() || parsedRef.gid,
    accessToken: preCheck.accessToken,
  });

  // 3. Terapkan Column Allowlist & sanitasi baris
  const sanitized = buildSanitizedSnapshot({
    rawRows: fetched.rawRows,
    headerRowIndex,
    selectedColumns: input.selectedColumns,
  });
  if (!sanitized.ok) {
    throw new Error(sanitized.errorMessage || "Gagal memproses kolom Spreadsheet.");
  }

  // 4. Simpan ke PostgreSQL di bawah isolasi RLS
  const category = (input.category || "Data Langsung").trim() || "Data Langsung";
  const aiInstructions = input.aiInstructions?.trim() || null;
  const visibilityScope =
    input.visibilityScope === "sub_persona_only" ? "sub_persona_only" : "root";

  const saved = await runOwnerTx(async (tx) => {
    const [row] = await tx<KbSheetSourceRecord[]>`
      INSERT INTO kb_sheet_sources (
        owner_id, category, title, source_mode, spreadsheet_id, spreadsheet_url,
        sheet_name, sheet_gid, header_row_index, available_columns, selected_columns,
        is_internal, is_active, ai_instructions, sync_ttl_seconds,
        row_count, snapshot_rows, snapshot_text, sync_status, last_synced_at, last_sync_error,
        visibility_scope
      )
      VALUES (
        ${ownerId}::uuid,
        ${category},
        ${title},
        ${input.sourceMode},
        ${parsedRef.spreadsheetId},
        ${parsedRef.canonicalUrl},
        ${fetched.activeSheetName},
        ${fetched.activeSheetGid},
        ${headerRowIndex},
        ${JSON.stringify(sanitized.availableColumns)}::text::jsonb,
        ${JSON.stringify(sanitized.matchedSelectedColumns)}::text::jsonb,
        ${Boolean(input.isInternal)},
        ${input.isActive !== false},
        ${aiInstructions},
        ${syncTtlSeconds},
        ${sanitized.rowCount},
        ${JSON.stringify(sanitized.snapshotRows)}::text::jsonb,
        ${sanitized.snapshotText},
        'synced',
        now(),
        NULL,
        ${visibilityScope}
      )
      RETURNING id, owner_id, category, title, source_mode, spreadsheet_id, spreadsheet_url,
                sheet_name, sheet_gid, header_row_index, available_columns, selected_columns,
                is_internal, is_active, visibility_scope, ai_instructions, sync_ttl_seconds, row_count,
                snapshot_rows, snapshot_text, sync_status, last_synced_at, last_sync_error,
                created_at, updated_at;
    `;
    let subPersonaIds: string[] = [];
    if (Array.isArray(input.subPersonaIds)) {
      subPersonaIds = await syncSingleSheetSubPersonaLinks(
        tx,
        ownerId,
        row!.id,
        Boolean(input.isInternal),
        input.subPersonaIds
      );
    }
    return { ...row!, sub_persona_ids: subPersonaIds };
  });

  return toKbSheetSummaryDto(saved);
}
