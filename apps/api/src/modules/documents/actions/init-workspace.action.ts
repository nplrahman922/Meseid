import type { Tx } from "../../../db/client";
import {
  createSpreadsheetWithTabs,
  ensureDriveFolder,
  getDriveFileMetadata,
  moveDriveFileToFolder,
  resolveOwnerWorkspaceAuth,
} from "../../../adapters/google-workspace";
import {
  FINANCE_WORKBOOK_BLUEPRINTS,
  WORKSPACE_ARCHIVE_FOLDER_NAME,
} from "../../finance/sheets/finance-blueprints.registry";
import { toSheetInitSpec } from "../../finance/sheets/finance-sheets.types";
import type { FinanceSheetBindingRecord, InitWorkspaceInput } from "../dokumen.types";

export interface InitWorkspaceDeps {
  resolveAuth?: typeof resolveOwnerWorkspaceAuth;
  ensureFolder?: typeof ensureDriveFolder;
  getMetadata?: typeof getDriveFileMetadata;
  createSpreadsheet?: typeof createSpreadsheetWithTabs;
  moveFile?: typeof moveDriveFileToFolder;
}

/**
 * Menginisialisasi folder kerja `Meseid / <Nama Usaha>` (`01`-`05`) serta 4 Google Sheets
 * (15 tab tanpa merged cells, header Row 5, proteksi warningOnly, & Named Ranges) secara idempoten.
 */
export async function initWorkspaceAction(
  tx: Tx,
  ownerId: string,
  input: InitWorkspaceInput = {},
  deps: InitWorkspaceDeps = {}
): Promise<{
  created: boolean;
  reusedExisting: boolean;
  binding: FinanceSheetBindingRecord;
}> {
  const fiscalYear = input.fiscalYear ?? new Date().getFullYear();
  const resolveAuth = deps.resolveAuth ?? resolveOwnerWorkspaceAuth;
  const ensureFolder = deps.ensureFolder ?? ensureDriveFolder;
  const getMetadata = deps.getMetadata ?? getDriveFileMetadata;
  const createSpreadsheet = deps.createSpreadsheet ?? createSpreadsheetWithTabs;
  const moveFile = deps.moveFile ?? moveDriveFileToFolder;

  const auth = await resolveAuth(tx, ownerId);
  if (!auth.ok || !auth.data) {
    throw new Error(auth.errorMessage || `Izin Google Drive belum siap (${auth.errorCode}).`);
  }
  const accessToken = auth.data.accessToken;

  const [existing] = await tx<FinanceSheetBindingRecord[]>`
    SELECT id, owner_id, fiscal_year, drive_root_folder_id,
           sheet_01_id, sheet_02_id, sheet_03_id, sheet_04_id, export_folder_id,
           binding_status, last_error, last_synced_at
    FROM finance_sheet_bindings
    WHERE owner_id = ${ownerId}::uuid AND fiscal_year = ${fiscalYear}
    LIMIT 1;
  `;

  if (
    !input.forceRecreate &&
    existing &&
    existing.binding_status === "connected" &&
    existing.drive_root_folder_id &&
    existing.sheet_01_id &&
    existing.sheet_02_id &&
    existing.sheet_03_id &&
    existing.sheet_04_id &&
    existing.export_folder_id
  ) {
    const check01 = await getMetadata(accessToken, existing.sheet_01_id);
    if (check01.ok) {
      return { created: false, reusedExisting: true, binding: existing };
    }
  }

  const [ownerRow] = await tx<{ business_name: string }[]>`
    SELECT business_name FROM owners WHERE id = ${ownerId}::uuid LIMIT 1;
  `;
  const businessName = ownerRow?.business_name?.trim() || "Usaha Saya";

  // 1. Folder root: Meseid / <Nama Usaha>
  const meseidParent = await ensureFolder(accessToken, "Meseid", null);
  if (!meseidParent.ok || !meseidParent.data) {
    throw new Error(`Gagal membuat folder root Meseid: ${meseidParent.errorMessage}`);
  }
  const tenantRoot = await ensureFolder(accessToken, businessName, meseidParent.data.id);
  if (!tenantRoot.ok || !tenantRoot.data) {
    throw new Error(`Gagal membuat folder usaha di Drive: ${tenantRoot.errorMessage}`);
  }
  const rootFolderId = tenantRoot.data.id;

  // 2. Folder arsip 05
  const archiveFolder = await ensureFolder(accessToken, WORKSPACE_ARCHIVE_FOLDER_NAME, rootFolderId);
  if (!archiveFolder.ok || !archiveFolder.data) {
    throw new Error(`Gagal membuat folder arsip 05: ${archiveFolder.errorMessage}`);
  }

  // 3. Subfolder 01-04 & 4 Google Sheets
  const createdIds: Record<string, string> = {};
  for (const wb of FINANCE_WORKBOOK_BLUEPRINTS) {
    const subFolder = await ensureFolder(accessToken, wb.folderName, rootFolderId);
    if (!subFolder.ok || !subFolder.data) {
      throw new Error(`Gagal membuat subfolder ${wb.folderName}: ${subFolder.errorMessage}`);
    }
    const createdSheet = await createSpreadsheet(accessToken, {
      title: `${wb.fileTitlePrefix} (${fiscalYear}) - ${businessName}`,
      tabs: wb.tabs.map((tab) => toSheetInitSpec(tab, businessName, fiscalYear)),
    });
    if (!createdSheet.ok || !createdSheet.data) {
      throw new Error(`Gagal membuat Spreadsheet ${wb.fileTitlePrefix}: ${createdSheet.errorMessage}`);
    }
    const moveRes = await moveFile(accessToken, createdSheet.data.spreadsheetId, subFolder.data.id);
    if (!moveRes.ok) {
      throw new Error(`Gagal memindahkan Spreadsheet ${wb.fileTitlePrefix}: ${moveRes.errorMessage}`);
    }
    createdIds[wb.slot] = createdSheet.data.spreadsheetId;
  }

  // 4. Simpan binding atomik & update google_connections.drive_root_folder_id
  const [saved] = await tx<FinanceSheetBindingRecord[]>`
    INSERT INTO finance_sheet_bindings (
      owner_id, fiscal_year, drive_root_folder_id,
      sheet_01_id, sheet_02_id, sheet_03_id, sheet_04_id, export_folder_id,
      binding_status, last_error, last_synced_at
    )
    VALUES (
      ${ownerId}::uuid,
      ${fiscalYear},
      ${rootFolderId},
      ${createdIds["01"]},
      ${createdIds["02"]},
      ${createdIds["03"]},
      ${createdIds["04"]},
      ${archiveFolder.data.id},
      'connected',
      NULL,
      now()
    )
    ON CONFLICT (owner_id, fiscal_year) DO UPDATE
    SET drive_root_folder_id = EXCLUDED.drive_root_folder_id,
        sheet_01_id = EXCLUDED.sheet_01_id,
        sheet_02_id = EXCLUDED.sheet_02_id,
        sheet_03_id = EXCLUDED.sheet_03_id,
        sheet_04_id = EXCLUDED.sheet_04_id,
        export_folder_id = EXCLUDED.export_folder_id,
        binding_status = 'connected',
        last_error = NULL,
        last_synced_at = now(),
        updated_at = now()
    RETURNING id, owner_id, fiscal_year, drive_root_folder_id,
              sheet_01_id, sheet_02_id, sheet_03_id, sheet_04_id, export_folder_id,
              binding_status, last_error, last_synced_at;
  `;

  await tx`
    UPDATE google_connections
    SET drive_root_folder_id = ${rootFolderId},
        updated_at = now()
    WHERE owner_id = ${ownerId}::uuid;
  `;

  return { created: true, reusedExisting: false, binding: saved! };
}
