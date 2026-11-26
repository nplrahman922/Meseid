import type { Tx } from "../../../db/client";
import {
  batchUpdateSheetValues,
  buildRebuildTabRequests,
  buildRenameSheetTabRequest,
  executeSpreadsheetBatchUpdate,
  getDriveFileMetadata,
  getSheetValues,
  getSpreadsheetMetadata,
  resolveOwnerWorkspaceAuth,
} from "../../../adapters/google-workspace";
import { findTabBlueprintByName, getWorkbookBlueprintBySlot, type TemplateSlot } from "../sheets/finance-blueprints.registry";
import { toSheetInitSpec } from "../sheets/finance-sheets.types";
import { inspectTabHeaderRow } from "../tracking/dynamic-header-mapper";
import type { ResyncWorkspaceInput, WorkspaceBindingStatus } from "../../documents/dokumen.types";
import { initWorkspaceAction, type InitWorkspaceDeps } from "../../documents/actions/init-workspace.action";
import { withFinanceSyncLock } from "./finance-sync-lock";
import { syncJournalRowsToTemplate01And02 } from "./journal-drive-rows.helper";
import { executeRippleFlushInTx, type RippleWorkerDeps } from "./ripple-dirty-queue.worker";

export interface WorkspaceResyncFullResult {
  bindingStatus: WorkspaceBindingStatus;
  checkedSheets: number;
  issues: string[];
  mode: "verify" | "tab" | "full";
  backupTabTitle?: string;
  syncedRows?: number;
}

export interface WorkspaceResyncDeps {
  resolveAuth?: typeof resolveOwnerWorkspaceAuth;
  getFileMeta?: typeof getDriveFileMetadata;
  getSpreadsheetMeta?: typeof getSpreadsheetMetadata;
  getValues?: typeof getSheetValues;
  batchUpdateSheet?: typeof executeSpreadsheetBatchUpdate;
  batchUpdateValues?: typeof batchUpdateSheetValues;
  initWorkspaceDeps?: InitWorkspaceDeps;
  rippleDeps?: RippleWorkerDeps;
}

/**
 * Mesin Resync & Self-Healing Workspace (`verify` / `tab` Non-Destructive Rebuild / `full` Recreate dari PostgreSQL).
 */
export async function executeWorkspaceResyncAction(
  tx: Tx,
  ownerId: string,
  input: ResyncWorkspaceInput = {},
  deps: WorkspaceResyncDeps = {}
): Promise<WorkspaceResyncFullResult> {
  const fiscalYear = input.fiscalYear ?? new Date().getFullYear();
  const mode = input.scope ?? input.mode ?? "verify";
  const resolveAuth = deps.resolveAuth ?? resolveOwnerWorkspaceAuth;
  const getFileMeta = deps.getFileMeta ?? getDriveFileMetadata;
  const getSsMeta = deps.getSpreadsheetMeta ?? getSpreadsheetMetadata;
  const getValuesFn = deps.getValues ?? getSheetValues;
  const batchSheetFn = deps.batchUpdateSheet ?? executeSpreadsheetBatchUpdate;
  const batchValuesFn = deps.batchUpdateValues ?? batchUpdateSheetValues;

  return withFinanceSyncLock(
    ownerId,
    async () => {
      const [binding] = await tx<any[]>`
        SELECT id::text AS id, sheet_01_id, sheet_02_id, sheet_03_id, sheet_04_id, binding_status
        FROM finance_sheet_bindings
        WHERE owner_id = ${ownerId}::uuid AND fiscal_year = ${fiscalYear}
        LIMIT 1;
      `;

      // Mode FULL Recreate dari PostgreSQL apabila Drive terhapus total atau diminta eksplisit (TC-MCP-42)
      if (mode === "full") {
        const initRes = await initWorkspaceAction(
          tx,
          ownerId,
          { fiscalYear, forceRecreate: true },
          deps.initWorkspaceDeps
        );
        await tx`
          DELETE FROM finance_sheet_row_map
          WHERE owner_id = ${ownerId}::uuid;
        `;
        let syncedRows = 0;
        const fullAuth = await resolveAuth(tx, ownerId);
        if (fullAuth.ok && fullAuth.data?.accessToken) {
          const syncRes = await syncJournalRowsToTemplate01And02(
            tx,
            fullAuth.data.accessToken,
            ownerId,
            fiscalYear,
            { sheet_01_id: initRes.binding.sheet_01_id, sheet_02_id: initRes.binding.sheet_02_id },
            {
              getSpreadsheetMeta: getSsMeta,
              getValues: getValuesFn,
              batchUpdateValues: batchValuesFn,
              batchUpdateSheet: batchSheetFn,
            }
          );
          syncedRows = syncRes.syncedRows;
        }
        await executeRippleFlushInTx(tx, ownerId, fiscalYear, {
          ...(deps.rippleDeps ?? {}),
          resolveAuth,
          getFileMeta,
          getSpreadsheetMeta: getSsMeta,
          getValues: getValuesFn,
          batchUpdateValues: batchValuesFn,
        });
        return {
          bindingStatus: initRes.binding.binding_status,
          checkedSheets: 4,
          issues: [],
          mode: "full",
          syncedRows,
        };
      }

      if (!binding) {
        return {
          bindingStatus: "uninitialized",
          checkedSheets: 0,
          issues: ["Workspace belum diinisialisasi untuk tahun buku ini."],
          mode,
        };
      }

      const auth = await resolveAuth(tx, ownerId);
      if (!auth.ok || !auth.data) {
        throw new Error(auth.errorMessage || "Izin Google Drive tidak valid.");
      }
      const accessToken = auth.data.accessToken;

      // Mode TAB: Non-Destructive Rebuild -> rename tab lama jadi *_backup_rusak_YYYYMMDD lalu buat ulang bersih & isi ulang dari DB (TC-MCP-41)
      if (mode === "tab") {
        const requestedTabTitle = (input.tabTitle ?? input.tabName)?.trim();
        if (!requestedTabTitle) {
          throw new Error("tabTitle wajib diisi untuk mode resync 'tab'.");
        }
        const tabBp = findTabBlueprintByName(requestedTabTitle);
        if (!tabBp) {
          throw new Error(`Tab blueprint '${requestedTabTitle}' tidak dikenal.`);
        }
        const spreadsheetId = binding[`sheet_${tabBp.slot}_id`];
        if (!spreadsheetId) {
          throw new Error(`Spreadsheet Template ${tabBp.slot} belum terikat.`);
        }
        const ssMeta = await getSsMeta(accessToken, spreadsheetId);
        if (!ssMeta.ok || !ssMeta.data) {
          throw new Error(ssMeta.errorMessage || "Gagal membaca metadata Spreadsheet.");
        }

        const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
        const baseBackupTitle = `${tabBp.title}_backup_rusak_${stamp}`;
        const existingTitles = new Set(ssMeta.data.sheets.map((s) => s.title.toLowerCase()));
        let backupTitle = baseBackupTitle;
        if (existingTitles.has(backupTitle.toLowerCase())) {
          backupTitle = `${baseBackupTitle}_${new Date().toISOString().slice(11, 19).replace(/:/g, "")}`;
        }

        const existingTab =
          ssMeta.data.sheets.find((s) => s.sheetId === tabBp.sheetId) ||
          ssMeta.data.sheets.find((s) => s.title.toLowerCase() === tabBp.title.toLowerCase());
        const existingIds = new Set(ssMeta.data.sheets.map((s) => s.sheetId));
        let targetSheetId = existingTab && existingTab.sheetId === tabBp.sheetId ? tabBp.sheetId + 5000 : tabBp.sheetId;
        while (existingIds.has(targetSheetId)) targetSheetId++;

        const requests: any[] = [];
        if (existingTab) {
          requests.push(buildRenameSheetTabRequest(existingTab.sheetId, backupTitle));
        }

        const [ownerRow] = await tx<{ business_name: string }[]>`
          SELECT business_name FROM owners WHERE id = ${ownerId}::uuid LIMIT 1;
        `;
        const baseSpec = toSheetInitSpec(tabBp, ownerRow?.business_name || "Usaha Saya", fiscalYear);
        const targetSpec = {
          ...baseSpec,
          sheetId: targetSheetId,
          protectedRanges: baseSpec.protectedRanges?.map((p) => ({
            ...p,
            range: { ...p.range, sheetId: targetSheetId },
          })),
          namedRanges: baseSpec.namedRanges?.map((n) => ({
            ...n,
            range: { ...n.range, sheetId: targetSheetId },
          })),
        };
        requests.push(...buildRebuildTabRequests(targetSpec));

        const batchRes = await batchSheetFn(accessToken, spreadsheetId, requests);
        if (!batchRes.ok) {
          throw new Error(batchRes.errorMessage || "Gagal membangun ulang tab yang rusak.");
        }

        await tx`
          DELETE FROM finance_sheet_row_map
          WHERE owner_id = ${ownerId}::uuid
            AND spreadsheet_id = ${spreadsheetId}
            AND sheet_name = ${tabBp.title};
        `;

        let syncedRows = 0;
        if (tabBp.slot === "01" || tabBp.slot === "02") {
          const syncRes = await syncJournalRowsToTemplate01And02(
            tx,
            accessToken,
            ownerId,
            fiscalYear,
            tabBp.slot === "01" ? { sheet_01_id: spreadsheetId } : { sheet_02_id: spreadsheetId },
            {
              getSpreadsheetMeta: getSsMeta,
              getValues: getValuesFn,
              batchUpdateValues: batchValuesFn,
              batchUpdateSheet: batchSheetFn,
            }
          );
          syncedRows = syncRes.syncedRows;
        } else {
          await executeRippleFlushInTx(tx, ownerId, fiscalYear, {
            ...(deps.rippleDeps ?? {}),
            resolveAuth,
            getFileMeta,
            getSpreadsheetMeta: getSsMeta,
            getValues: getValuesFn,
            batchUpdateValues: batchValuesFn,
          });
        }

        await tx`
          UPDATE finance_sheet_bindings
          SET binding_status = 'connected', last_error = NULL, last_synced_at = now(), updated_at = now()
          WHERE id = ${binding.id}::uuid;
        `;

        return {
          bindingStatus: "connected",
          checkedSheets: 1,
          issues: [],
          mode: "tab",
          backupTabTitle: existingTab ? backupTitle : undefined,
          syncedRows,
        };
      }

      // Mode VERIFY (Pre-Flight audit Row 5 + trashed/404 detection)
      const slotEntries: Array<{ slot: TemplateSlot; id: string | null }> = [
        { slot: "01", id: binding.sheet_01_id },
        { slot: "02", id: binding.sheet_02_id },
        { slot: "03", id: binding.sheet_03_id },
        { slot: "04", id: binding.sheet_04_id },
      ];

      const issues: string[] = [];
      let hasMissing = false;
      let hasSchemaCorrupted = false;
      let checkedSheets = 0;

      for (const item of slotEntries) {
        if (!item.id) {
          hasMissing = true;
          issues.push(`Template ${item.slot} belum terikat.`);
          continue;
        }
        const fileMeta = await getFileMeta(accessToken, item.id);
        if (!fileMeta.ok) {
          hasMissing = true;
          issues.push(`Template ${item.slot}: ${fileMeta.errorMessage}`);
          continue;
        }
        const ssMeta = await getSsMeta(accessToken, item.id);
        if (!ssMeta.ok || !ssMeta.data) {
          hasSchemaCorrupted = true;
          issues.push(`Gagal membaca struktur Spreadsheet ${item.slot}.`);
          continue;
        }
        checkedSheets++;
        const blueprint = getWorkbookBlueprintBySlot(item.slot);
        for (const tabBp of blueprint.tabs) {
          const check = await inspectTabHeaderRow(
            accessToken,
            item.id,
            tabBp,
            ssMeta.data.sheets,
            getValuesFn
          );
          if (!check.ok) {
            hasSchemaCorrupted = true;
            issues.push(...check.issues);
          }
        }
      }

      const nextStatus: WorkspaceBindingStatus = hasMissing
        ? "missing_or_trashed"
        : hasSchemaCorrupted
          ? "schema_corrupted"
          : "connected";
      const lastError = issues.length > 0 ? issues.join(" | ").slice(0, 500) : null;

      await tx`
        UPDATE finance_sheet_bindings
        SET binding_status = ${nextStatus},
            last_error = ${lastError},
            last_synced_at = now(),
            updated_at = now()
        WHERE id = ${binding.id}::uuid;
      `;

      if (nextStatus === "connected") {
        await syncJournalRowsToTemplate01And02(tx, accessToken, ownerId, fiscalYear, binding, {
          getSpreadsheetMeta: getSsMeta,
          getValues: getValuesFn,
          batchUpdateValues: batchValuesFn,
          batchUpdateSheet: batchSheetFn,
        });
        await executeRippleFlushInTx(tx, ownerId, fiscalYear, {
          ...(deps.rippleDeps ?? {}),
          resolveAuth,
          getFileMeta,
          getSpreadsheetMeta: getSsMeta,
          getValues: getValuesFn,
          batchUpdateValues: batchValuesFn,
        });
      }

      return { bindingStatus: nextStatus, checkedSheets, issues, mode: "verify" };
    },
    { forceInProcessOnly: deps.rippleDeps?.useInProcessLockOnly }
  );
}
