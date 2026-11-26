import { withOwnerContext } from "../../../db/client";
import { createModuleLogger } from "../../../logs";
import {
  getDriveFileMetadata,
  getSheetValues,
  getSpreadsheetMetadata,
  batchUpdateSheetValues,
  executeSpreadsheetBatchUpdate,
  searchRowDeveloperMetadata,
  resolveOwnerWorkspaceAuth,
} from "../../../adapters/google-workspace";
import { withFinanceSyncLock } from "./finance-sync-lock";
import { syncJournalRowsToTemplate01And02 } from "./journal-drive-rows.helper";
import { executeRippleFlushInTx, type RippleWorkerDeps } from "./ripple-dirty-queue.worker";
import type { SheetRowWriterDeps } from "./sheet-row-writer";

const syncLogger = createModuleLogger("finance-drive-sync");
const pendingTimers = new Map<string, Timer>();

export interface FullDriveSyncDeps extends RippleWorkerDeps, SheetRowWriterDeps {
  searchMetadata?: typeof searchRowDeveloperMetadata;
  batchUpdateSheet?: typeof executeSpreadsheetBatchUpdate;
}

/**
 * Menjalankan sinkronisasi penuh Template 01–04 ke Google Drive secara atomik di bawah Redis Lock.
 */
export async function syncOwnerWorkspaceAllSheets(
  ownerId: string,
  userId: string | null,
  fiscalYear: number,
  deps: FullDriveSyncDeps = {}
): Promise<{ status: "synced" | "skipped" | "error"; syncedRows: number; reason?: string }> {
  const runner = (fn: (tx: any) => Promise<any>) =>
    withOwnerContext(ownerId, userId || ownerId, fn);

  return withFinanceSyncLock(
    ownerId,
    async () =>
      runner(async (tx) => {
        const [binding] = await tx<any[]>`
          SELECT id::text AS id, sheet_01_id, sheet_02_id, sheet_03_id, sheet_04_id, binding_status
          FROM finance_sheet_bindings
          WHERE owner_id = ${ownerId}::uuid AND fiscal_year = ${fiscalYear}
          LIMIT 1;
        `;
        if (!binding || (!binding.sheet_01_id && !binding.sheet_03_id)) {
          return { status: "skipped" as const, syncedRows: 0, reason: "Workspace Drive belum terikat." };
        }

        const resolveAuth = deps.resolveAuth ?? resolveOwnerWorkspaceAuth;
        const auth = await resolveAuth(tx, ownerId);
        if (!auth.ok || !auth.data) {
          return { status: "skipped" as const, syncedRows: 0, reason: auth.errorMessage || "Drive belum terhubung." };
        }

        const rowRes = await syncJournalRowsToTemplate01And02(
          tx,
          auth.data.accessToken,
          ownerId,
          fiscalYear,
          binding,
          {
            getSpreadsheetMeta: deps.getSpreadsheetMeta ?? getSpreadsheetMetadata,
            getValues: deps.getValues ?? getSheetValues,
            batchUpdateValues: deps.batchUpdateValues ?? batchUpdateSheetValues,
            batchUpdateSheet: deps.batchUpdateSheet ?? executeSpreadsheetBatchUpdate,
            searchMetadata: deps.searchMetadata ?? searchRowDeveloperMetadata,
          }
        );

        const rippleRes = await executeRippleFlushInTx(tx, ownerId, fiscalYear, {
          ...deps,
          resolveAuth,
          getFileMeta: deps.getFileMeta ?? getDriveFileMetadata,
          getSpreadsheetMeta: deps.getSpreadsheetMeta ?? getSpreadsheetMetadata,
          getValues: deps.getValues ?? getSheetValues,
          batchUpdateValues: deps.batchUpdateValues ?? batchUpdateSheetValues,
        });

        return {
          status: rippleRes.status,
          syncedRows: rowRes.syncedRows,
          reason: rippleRes.reason,
        };
      }),
    { forceInProcessOnly: deps.useInProcessLockOnly }
  );
}

/**
 * Antrekan sinkronisasi latar belakang (debounce 1.5 detik) setelah mutasi pembukuan di PostgreSQL.
 * Dinonaktifkan otomatis di NODE_ENV=test agar tidak meninggalkan timer terbuka pasca-test.
 */
export function enqueueDriveTransactionSync(ownerId: string, txDate?: string | null): void {
  if (process.env.NODE_ENV === "test") return;

  const year = txDate && /^\d{4}/.test(txDate) ? Number(txDate.slice(0, 4)) : new Date().getFullYear();
  const prev = pendingTimers.get(ownerId);
  if (prev) clearTimeout(prev);

  const timer = setTimeout(async () => {
    pendingTimers.delete(ownerId);
    try {
      const res = await syncOwnerWorkspaceAllSheets(ownerId, null, year);
      if (res.status === "synced" && res.syncedRows > 0) {
        syncLogger.info("Auto-sync transaksi ke Google Sheets Drive berhasil", {
          ownerId,
          fiscalYear: year,
          syncedRows: res.syncedRows,
        });
      }
    } catch (err: any) {
      syncLogger.warn(`Auto-sync Google Sheets Drive gagal (non-fatal): ${err?.message || err}`, {
        ownerId,
        fiscalYear: year,
      });
    }
  }, 1500);

  pendingTimers.set(ownerId, timer);
}
