import type { Tx } from "../../../db/client";
import {
  getDriveFileMetadata,
  resolveOwnerWorkspaceAuth,
} from "../../../adapters/google-workspace";
import type { BindWorkspaceInput, FinanceSheetBindingRecord } from "../dokumen.types";

const GOOGLE_SHEET_MIME = "application/vnd.google-apps.spreadsheet";
const GOOGLE_FOLDER_MIME = "application/vnd.google-apps.folder";

export interface BindWorkspaceDeps {
  resolveAuth?: typeof resolveOwnerWorkspaceAuth;
  getMetadata?: typeof getDriveFileMetadata;
}

/**
 * Mengikat file Google Sheets/Folder pilihan eksplisit Owner (Google Picker) ke `finance_sheet_bindings`
 * setelah memverifikasi kepemilikan akses (`drive.file`), status tidak trashed, & tipe MIME valid.
 */
export async function bindWorkspaceAction(
  tx: Tx,
  ownerId: string,
  input: BindWorkspaceInput,
  deps: BindWorkspaceDeps = {}
): Promise<FinanceSheetBindingRecord> {
  const fiscalYear = input.fiscalYear ?? new Date().getFullYear();
  const resolveAuth = deps.resolveAuth ?? resolveOwnerWorkspaceAuth;
  const getMetadata = deps.getMetadata ?? getDriveFileMetadata;

  const auth = await resolveAuth(tx, ownerId);
  if (!auth.ok || !auth.data) {
    throw new Error(auth.errorMessage || `Izin Google Drive belum aktif (${auth.errorCode}).`);
  }
  const accessToken = auth.data.accessToken;

  const sheetChecks: Array<{ label: string; id?: string | null }> = [
    { label: "Template 01", id: input.sheet01Id },
    { label: "Template 02", id: input.sheet02Id },
    { label: "Template 03", id: input.sheet03Id },
    { label: "Template 04", id: input.sheet04Id },
  ];

  for (const item of sheetChecks) {
    if (!item.id?.trim()) continue;
    const meta = await getMetadata(accessToken, item.id.trim());
    if (!meta.ok || !meta.data) {
      throw new Error(`${item.label} tidak dapat diakses atau berada di Trash: ${meta.errorMessage}`);
    }
    if (meta.data.mimeType !== GOOGLE_SHEET_MIME) {
      throw new Error(`${item.label} bukan file Google Sheets yang valid.`);
    }
  }

  const folderChecks: Array<{ label: string; id?: string | null }> = [
    { label: "Folder Root Drive", id: input.driveRootFolderId },
    { label: "Folder Arsip 05", id: input.exportFolderId },
  ];

  for (const item of folderChecks) {
    if (!item.id?.trim()) continue;
    const meta = await getMetadata(accessToken, item.id.trim());
    if (!meta.ok || !meta.data) {
      throw new Error(`${item.label} tidak dapat diakses: ${meta.errorMessage}`);
    }
    if (meta.data.mimeType !== GOOGLE_FOLDER_MIME) {
      throw new Error(`${item.label} bukan folder Google Drive yang valid.`);
    }
  }

  const [saved] = await tx<FinanceSheetBindingRecord[]>`
    INSERT INTO finance_sheet_bindings (
      owner_id, fiscal_year, drive_root_folder_id,
      sheet_01_id, sheet_02_id, sheet_03_id, sheet_04_id, export_folder_id,
      binding_status, last_error, last_synced_at
    )
    VALUES (
      ${ownerId}::uuid,
      ${fiscalYear},
      ${input.driveRootFolderId?.trim() || null},
      ${input.sheet01Id?.trim() || null},
      ${input.sheet02Id?.trim() || null},
      ${input.sheet03Id?.trim() || null},
      ${input.sheet04Id?.trim() || null},
      ${input.exportFolderId?.trim() || null},
      'connected',
      NULL,
      now()
    )
    ON CONFLICT (owner_id, fiscal_year) DO UPDATE
    SET drive_root_folder_id = COALESCE(EXCLUDED.drive_root_folder_id, finance_sheet_bindings.drive_root_folder_id),
        sheet_01_id = COALESCE(EXCLUDED.sheet_01_id, finance_sheet_bindings.sheet_01_id),
        sheet_02_id = COALESCE(EXCLUDED.sheet_02_id, finance_sheet_bindings.sheet_02_id),
        sheet_03_id = COALESCE(EXCLUDED.sheet_03_id, finance_sheet_bindings.sheet_03_id),
        sheet_04_id = COALESCE(EXCLUDED.sheet_04_id, finance_sheet_bindings.sheet_04_id),
        export_folder_id = COALESCE(EXCLUDED.export_folder_id, finance_sheet_bindings.export_folder_id),
        binding_status = 'connected',
        last_error = NULL,
        last_synced_at = now(),
        updated_at = now()
    RETURNING id, owner_id, fiscal_year, drive_root_folder_id,
              sheet_01_id, sheet_02_id, sheet_03_id, sheet_04_id, export_folder_id,
              binding_status, last_error, last_synced_at;
  `;

  if (saved?.drive_root_folder_id) {
    await tx`
      UPDATE google_connections
      SET drive_root_folder_id = ${saved.drive_root_folder_id}, updated_at = now()
      WHERE owner_id = ${ownerId}::uuid;
    `;
  }

  return saved!;
}
