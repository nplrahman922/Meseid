import { withOwnerContext, type Tx } from "../../../db/client";
import {
  batchUpdateSheetValues,
  clearSheetRange,
  getDriveFileMetadata,
  getSheetValues,
  getSpreadsheetMetadata,
  resolveOwnerWorkspaceAuth,
} from "../../../adapters/google-workspace";
import { getWorkbookBlueprintBySlot } from "../sheets/finance-blueprints.registry";
import { inspectTabHeaderRow } from "../tracking/dynamic-header-mapper";
import { withFinanceSyncLock } from "./finance-sync-lock";
import { buildReportsAndTaxRows } from "./sheet-projection-builders.helper";

export interface RippleWorkerDeps {
  resolveAuth?: typeof resolveOwnerWorkspaceAuth;
  getFileMeta?: typeof getDriveFileMetadata;
  getSpreadsheetMeta?: typeof getSpreadsheetMetadata;
  getValues?: typeof getSheetValues;
  batchUpdateValues?: typeof batchUpdateSheetValues;
  clearRange?: typeof clearSheetRange;
  loadReportRows?: typeof buildReportsAndTaxRows;
  useInProcessLockOnly?: boolean;
}

const activeTimers = new Map<string, Timer>();
const pendingMeta = new Map<
  string,
  { ownerId: string; userId: string | null; fiscalYear: number; txDate?: string }
>();

/**
 * Menandai arsip PDF/XLSX di tabel `documents` (`kind = 'laporan'`) menjadi `'outdated'`
 * agar Owner tahu dokumen statis periode tersebut perlu diekspor ulang sebagai versi baru (`v2`).
 */
export async function markOutdatedReportArchives(
  tx: Tx,
  ownerId: string,
  txDate?: string
): Promise<number> {
  const updated = await tx<{ id: string }[]>`
    UPDATE documents
    SET sync_status = 'outdated',
        updated_at = now()
    WHERE owner_id = ${ownerId}::uuid
      AND kind = 'laporan'
      AND sync_status = 'current'
      AND (
        ${txDate ?? null}::date IS NULL
        OR period_start IS NULL
        OR (${txDate ?? null}::date BETWEEN period_start AND period_end)
      )
    RETURNING id::text AS id;
  `;
  return updated.length;
}

/**
 * Inti eksekusi flush Template 03 & 04 di dalam transaksi & sync lock yang sudah aktif
 * (dapat dipanggil baik oleh debounced worker maupun langsung dari `workspace-resync.action`).
 */
export async function executeRippleFlushInTx(
  tx: Tx,
  ownerId: string,
  fiscalYear: number,
  deps: RippleWorkerDeps = {}
): Promise<{ status: "synced" | "skipped" | "error"; outdatedDocsMarked: number; reason?: string }> {
  const resolveAuth = deps.resolveAuth ?? resolveOwnerWorkspaceAuth;
  const getFileMeta = deps.getFileMeta ?? getDriveFileMetadata;
  const getSsMeta = deps.getSpreadsheetMeta ?? getSpreadsheetMetadata;
  const batchValues = deps.batchUpdateValues ?? batchUpdateSheetValues;
  const loadRows = deps.loadReportRows ?? buildReportsAndTaxRows;

  const [binding] = await tx<any[]>`
    SELECT id::text AS id, sheet_03_id, sheet_04_id, binding_status
    FROM finance_sheet_bindings
    WHERE owner_id = ${ownerId}::uuid AND fiscal_year = ${fiscalYear}
    LIMIT 1;
  `;

  if (!binding || !binding.sheet_03_id || !binding.sheet_04_id) {
    return {
      status: "skipped",
      outdatedDocsMarked: 0,
      reason: "Workspace Drive belum terikat untuk tahun buku ini.",
    };
  }

  const auth = await resolveAuth(tx, ownerId);
  if (!auth.ok || !auth.data) {
    return {
      status: "skipped",
      outdatedDocsMarked: 0,
      reason: auth.errorMessage || "Scope Google Drive belum aktif.",
    };
  }
  const token = auth.data.accessToken;

  const [meta03, meta04] = await Promise.all([
    getFileMeta(token, binding.sheet_03_id),
    getFileMeta(token, binding.sheet_04_id),
  ]);
  if (!meta03.ok || !meta04.ok) {
    await tx`
      UPDATE finance_sheet_bindings
      SET binding_status = 'missing_or_trashed',
          last_error = 'File Template 03 atau 04 tidak ditemukan atau di Trash saat Ripple Sync.',
          updated_at = now()
      WHERE id = ${binding.id}::uuid;
    `;
    return {
      status: "error",
      outdatedDocsMarked: 0,
      reason: "Template 03/04 missing_or_trashed.",
    };
  }

  const [ss03, ss04] = await Promise.all([
    getSsMeta(token, binding.sheet_03_id),
    getSsMeta(token, binding.sheet_04_id),
  ]);
  const reportData = await loadRows(tx, ownerId, fiscalYear, ss03.ok ? ss03.data?.locale : undefined);
  const clearFn = deps.clearRange ?? (!deps.batchUpdateValues ? clearSheetRange : undefined);

  if (ss03.ok && ss03.data) {
    const bp03 = getWorkbookBlueprintBySlot("03");
    const tabPayloads: Array<{ sheetTitle: string; rows: any[][] }> = [
      { sheetTitle: "Buku_Besar", rows: reportData.bukuBesar ?? [] },
      { sheetTitle: "Neraca_Saldo", rows: reportData.neracaSaldo ?? [] },
      { sheetTitle: "Matriks_Mingguan", rows: reportData.matriksMingguan ?? [] },
      { sheetTitle: "Pendapatan_Bulanan", rows: reportData.pendapatanBulanan ?? [] },
      { sheetTitle: "Bulanan_Komparatif", rows: reportData.bulananKomparatif ?? [] },
      { sheetTitle: "Tahunan_12_Bulan", rows: reportData.tahunan12Bulan ?? [] },
      { sheetTitle: "Analisis_DER", rows: reportData.analisisDer ?? [] },
    ];
    const updates03: Array<{ range: string; values: any[][] }> = [];
    for (const tp of tabPayloads) {
      const tabBp = bp03.tabs.find((t) => t.title === tp.sheetTitle);
      if (!tabBp) continue;
      const mapRes = await inspectTabHeaderRow(
        token,
        binding.sheet_03_id,
        tabBp,
        ss03.data.sheets,
        deps.getValues
      );
      if (mapRes.ok) {
        if (clearFn) {
          await clearFn(token, binding.sheet_03_id, `'${mapRes.actualTabTitle}'!A6:P500`).catch(() => {});
        }
        if (tp.rows.length > 0) {
          updates03.push({
            range: `'${mapRes.actualTabTitle}'!A6`,
            values: tp.rows,
          });
        }
      }
    }
    if (updates03.length > 0) {
      await batchValues(token, binding.sheet_03_id, updates03);
    }
  }

  if (ss04.ok && ss04.data) {
    const bp04 = getWorkbookBlueprintBySlot("04");
    const tabSpt = bp04.tabs[0];
    const mapRes04 = await inspectTabHeaderRow(
      token,
      binding.sheet_04_id,
      tabSpt,
      ss04.data.sheets,
      deps.getValues
    );
    if (mapRes04.ok && reportData.helperSpt.length > 0) {
      await batchValues(token, binding.sheet_04_id, [
        { range: `'${mapRes04.actualTabTitle}'!A6`, values: reportData.helperSpt },
      ]);
    }
  }

  await tx`
    UPDATE finance_sheet_bindings
    SET binding_status = 'connected',
        last_error = NULL,
        last_synced_at = now(),
        updated_at = now()
    WHERE id = ${binding.id}::uuid;
  `;

  return { status: "synced", outdatedDocsMarked: 0 };
}

/**
 * Menjalankan sinkronisasi Template 03 (`Laporan Keuangan`) & Template 04 (`Helper_SPT_Tahunan`)
 * dari PostgreSQL di bawah Redis Distributed Lock per `owner_id` (TC-MCP-44 & TC-MCP-45).
 */
export async function flushFinanceReportRipple(
  ownerId: string,
  userId: string | null,
  fiscalYear: number,
  deps: RippleWorkerDeps = {}
): Promise<{ status: "synced" | "skipped" | "error"; outdatedDocsMarked: number; reason?: string }> {
  return withFinanceSyncLock(
    ownerId,
    async () => {
      return withOwnerContext(ownerId, userId || ownerId, (tx) =>
        executeRippleFlushInTx(tx, ownerId, fiscalYear, deps)
      );
    },
    { forceInProcessOnly: deps.useInProcessLockOnly }
  );
}

/**
 * Memasukkan permintaan refresh Template 03/04 ke antrean debounce 3,5 detik:
 * N mutasi beruntun dalam jendela debounce digabung menjadi 1 kali eksekusi (TC-MCP-45).
 */
export function enqueueFinanceRippleSync(
  ownerId: string,
  options: {
    userId?: string | null;
    fiscalYear?: number;
    txDate?: string;
    debounceMs?: number;
    immediate?: boolean;
    deps?: RippleWorkerDeps;
    onFlushed?: (res: Awaited<ReturnType<typeof flushFinanceReportRipple>>) => void;
  } = {}
): Promise<Awaited<ReturnType<typeof flushFinanceReportRipple>>> {
  const fiscalYear = options.fiscalYear ?? (options.txDate ? Number(options.txDate.slice(0, 4)) : new Date().getFullYear());
  const debounceMs = options.debounceMs ?? 3500;

  const prev = activeTimers.get(ownerId);
  if (prev) {
    clearTimeout(prev);
    activeTimers.delete(ownerId);
  }

  pendingMeta.set(ownerId, {
    ownerId,
    userId: options.userId ?? null,
    fiscalYear,
    txDate: options.txDate,
  });

  if (options.immediate) {
    const meta = pendingMeta.get(ownerId)!;
    pendingMeta.delete(ownerId);
    return flushFinanceReportRipple(meta.ownerId, meta.userId, meta.fiscalYear, options.deps).then(
      (res) => {
        options.onFlushed?.(res);
        return res;
      }
    );
  }

  return new Promise((resolve) => {
    const timer = setTimeout(async () => {
      activeTimers.delete(ownerId);
      const meta = pendingMeta.get(ownerId);
      pendingMeta.delete(ownerId);
      if (!meta) {
        resolve({ status: "skipped", outdatedDocsMarked: 0 });
        return;
      }
      const res = await flushFinanceReportRipple(
        meta.ownerId,
        meta.userId,
        meta.fiscalYear,
        options.deps
      );
      options.onFlushed?.(res);
      resolve(res);
    }, debounceMs);
    activeTimers.set(ownerId, timer);
  });
}

export function getActiveRippleTimerCount(): number {
  return activeTimers.size;
}
