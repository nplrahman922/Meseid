import { withSystemContext, type Tx } from "../../../db/client";
import { createModuleLogger } from "../../../logs";
import {
  resolveOwnerWorkspaceAuth,
  toUserFriendlyWorkspaceError,
} from "../../../adapters/google-workspace";
import {
  MAX_FILTERED_PROMPT_ROWS,
  MAX_FULL_PROMPT_ROWS,
  parseJsonbArray,
  type KbSheetSourceRecord,
} from "../../owner/kb/sheets/kb-sheet.types";
import {
  buildSanitizedSnapshot,
  filterRelevantSheetRows,
  formatSheetRowsAsLines,
} from "../../owner/kb/sheets/helpers/sheet-rows.sanitizer";
import { fetchSheetMatrixExternal } from "../../owner/kb/sheets/helpers/sheet-fetch.orchestrator";

const logger = createModuleLogger("kb-sheet-context-loader");
const LAZY_SYNC_TIMEOUT_MS = 4_000;

/**
 * In-memory singleflight lock per `kb_sheet_sources.id` untuk mencegah stampede
 * ketika banyak pelanggan chat bersamaan saat TTL snapshot habis.
 */
const inflightRefreshLocks = new Map<string, Promise<KbSheetSourceRecord>>();

export interface KbSheetContextLoaderDeps {
  resolveAuth?: typeof resolveOwnerWorkspaceAuth;
  fetchMatrix?: typeof fetchSheetMatrixExternal;
  runSystemTx?: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  nowMs?: () => number;
  timeoutMs?: number;
}

function formatUpdatedTimestamp(val: Date | string | null | undefined, tz: string): string {
  if (!val) return "belum disinkronkan";
  const d = new Date(val);
  if (isNaN(d.getTime())) return "terkini";
  try {
    return new Intl.DateTimeFormat("id-ID", {
      timeZone: tz,
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(d);
  } catch {
    return d.toISOString();
  }
}

export function isSheetSnapshotStale(
  source: Pick<KbSheetSourceRecord, "last_synced_at" | "sync_ttl_seconds">,
  nowMs = Date.now()
): boolean {
  if (!source.last_synced_at) return true;
  const lastMs = new Date(source.last_synced_at).getTime();
  if (isNaN(lastMs)) return true;
  const ttlMs = Math.max(60, Number(source.sync_ttl_seconds) || 180) * 1000;
  return nowMs - lastMs >= ttlMs;
}

async function refreshSingleSheetWithFallback(
  source: KbSheetSourceRecord,
  deps: KbSheetContextLoaderDeps = {}
): Promise<KbSheetSourceRecord> {
  const existingPromise = inflightRefreshLocks.get(source.id);
  if (existingPromise) {
    return await existingPromise;
  }

  const runSystemTx = deps.runSystemTx ?? withSystemContext;
  const resolveAuth = deps.resolveAuth ?? resolveOwnerWorkspaceAuth;
  const fetchMatrix = deps.fetchMatrix ?? fetchSheetMatrixExternal;
  const timeoutMs = deps.timeoutMs ?? LAZY_SYNC_TIMEOUT_MS;

  const task = (async (): Promise<KbSheetSourceRecord> => {
    try {
      let accessToken: string | undefined;
      if (source.source_mode === "google_drive") {
        const auth = await runSystemTx((tx) => resolveAuth(tx, source.owner_id));
        if (!auth.ok || !auth.data) {
          throw new Error(auth.errorMessage || "Izin Google Drive tidak tersedia.");
        }
        accessToken = auth.data.accessToken;
      }

      const fetched = await fetchMatrix({
        sourceMode: source.source_mode,
        spreadsheetId: source.spreadsheet_id,
        sheetName: source.sheet_name,
        sheetGid: source.sheet_gid,
        accessToken,
        timeoutMs,
      });

      const sanitized = buildSanitizedSnapshot({
        rawRows: fetched.rawRows,
        headerRowIndex: source.header_row_index,
        selectedColumns: parseJsonbArray<string>(source.selected_columns),
      });

      if (!sanitized.ok) {
        throw new Error(sanitized.errorMessage || "Kolom terpilih tidak ditemukan.");
      }

      const nowIso = new Date().toISOString();
      await runSystemTx(async (tx) => {
        await tx`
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
          WHERE id = ${source.id}::uuid AND owner_id = ${source.owner_id}::uuid;
        `;
      });

      return {
        ...source,
        available_columns: sanitized.availableColumns,
        selected_columns: sanitized.matchedSelectedColumns,
        row_count: sanitized.rowCount,
        snapshot_rows: sanitized.snapshotRows,
        snapshot_text: sanitized.snapshotText,
        sync_status: "synced",
        last_synced_at: nowIso,
        last_sync_error: null,
      };
    } catch (err: any) {
      const friendlyErr = toUserFriendlyWorkspaceError(
        err?.message,
        "Sinkronisasi otomatis Spreadsheet gagal; memakai snapshot terakhir."
      );
      logger.warn("Lazy-refresh Live Spreadsheet KB gagal, menggunakan snapshot terakhir (fallback)", {
        sourceId: source.id,
        ownerId: source.owner_id,
        error: err?.message,
      });

      await runSystemTx(async (tx) => {
        await tx`
          UPDATE kb_sheet_sources
          SET sync_status = 'error',
              last_sync_error = ${friendlyErr},
              updated_at = now()
          WHERE id = ${source.id}::uuid AND owner_id = ${source.owner_id}::uuid;
        `;
      }).catch(() => {});

      return {
        ...source,
        sync_status: "error",
        last_sync_error: friendlyErr,
      };
    } finally {
      inflightRefreshLocks.delete(source.id);
    }
  })();

  inflightRefreshLocks.set(source.id, task);
  return await task;
}

/**
 * Memformat satu sumber Live Spreadsheet menjadi blok teks konteks AI,
 * lengkap dengan cap waktu pembaruan, aturan interpretasi, dan pra-filter baris relevan bila > 50 baris.
 */
export function formatSingleKbSheetPromptBlock(
  source: KbSheetSourceRecord,
  options: { timezone: string; userMessage?: string }
): string {
  const rows = parseJsonbArray<Record<string, string>>(source.snapshot_rows);
  const cols = parseJsonbArray<string>(source.selected_columns);
  const updatedStr = formatUpdatedTimestamp(source.last_synced_at, options.timezone);

  const lines: string[] = [];
  lines.push(
    `[DATA LANGSUNG SPREADSHEET: "${source.title}" | Kategori: ${source.category.toUpperCase()} | Diperbarui: ${updatedStr} | Total: ${rows.length} baris]`
  );

  if (source.ai_instructions?.trim()) {
    lines.push(`Aturan Baca Data: ${source.ai_instructions.trim()}`);
  }

  if (rows.length === 0) {
    lines.push("Data Valid Saat Ini: (Belum ada baris data valid di Spreadsheet).");
    return lines.join("\n");
  }

  if (rows.length > MAX_FULL_PROMPT_ROWS) {
    const filtered = filterRelevantSheetRows(
      rows,
      options.userMessage || "",
      MAX_FILTERED_PROMPT_ROWS
    );
    lines.push(
      `Data Valid Relevan (menampilkan ${filtered.rows.length} dari ${rows.length} baris yang cocok dengan pertanyaan):`
    );
    lines.push(formatSheetRowsAsLines(filtered.rows, cols));
  } else {
    lines.push("Data Valid Saat Ini:");
    lines.push(source.snapshot_text?.trim() || formatSheetRowsAsLines(rows, cols));
  }

  return lines.join("\n");
}

export class KbSheetContextLoader {
  /**
   * Menyegarkan sumber Live Spreadsheet yang kedaluwarsa (di luar transaksi DB)
   * lalu menyusun blok teks konteks untuk disuntikkan ke prompt AI.
   */
  static async buildPromptBlocks(
    sources: KbSheetSourceRecord[],
    options: { timezone: string; userMessage?: string },
    deps: KbSheetContextLoaderDeps = {}
  ): Promise<string[]> {
    if (!Array.isArray(sources) || sources.length === 0) return [];
    const nowMs = deps.nowMs ? deps.nowMs() : Date.now();

    const resolvedSources = await Promise.all(
      sources.map((src) =>
        isSheetSnapshotStale(src, nowMs)
          ? refreshSingleSheetWithFallback(src, deps)
          : Promise.resolve(src)
      )
    );

    return resolvedSources.map((src) => formatSingleKbSheetPromptBlock(src, options));
  }
}
