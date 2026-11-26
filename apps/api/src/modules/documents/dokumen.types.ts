export type WorkspaceBindingStatus =
  | "uninitialized"
  | "connected"
  | "schema_corrupted"
  | "missing_or_trashed"
  | "sync_error";

export type FinanceExportFormat = "pdf" | "xlsx";
export type ReportGranularity = "daily" | "weekly" | "monthly" | "annual";
export type ReportScope =
  | "paket_lengkap"
  | "laba_rugi"
  | "neraca"
  | "buku_kas"
  | "utang_piutang";

export interface FinanceSheetBindingRecord {
  id: string;
  owner_id: string;
  fiscal_year: number;
  drive_root_folder_id: string | null;
  sheet_01_id: string | null;
  sheet_02_id: string | null;
  sheet_03_id: string | null;
  sheet_04_id: string | null;
  export_folder_id: string | null;
  binding_status: WorkspaceBindingStatus;
  last_error: string | null;
  last_synced_at: Date | string | null;
}

export interface WorkspaceStatusPayload {
  fiscalYear: number;
  businessName: string;
  isPro: boolean;
  googleConnected: boolean;
  hasDriveScope: boolean;
  hasCalendarScope: boolean;
  accountEmail: string | null;
  binding: FinanceSheetBindingRecord | null;
  localBackupReady: boolean;
}

export interface InitWorkspaceInput {
  fiscalYear?: number;
  forceRecreate?: boolean;
}

export interface BindWorkspaceInput {
  fiscalYear?: number;
  driveRootFolderId?: string | null;
  sheet01Id?: string | null;
  sheet02Id?: string | null;
  sheet03Id?: string | null;
  sheet04Id?: string | null;
  exportFolderId?: string | null;
}

export interface ResyncWorkspaceInput {
  fiscalYear?: number;
  scope?: "verify" | "tab" | "full";
  tabTitle?: string;
  mode?: "verify" | "tab" | "full";
  tabName?: string;
}

export interface ExportFinanceDocumentInput {
  periodStart: string;
  periodEnd: string;
  format: FinanceExportFormat;
  granularity?: "auto" | ReportGranularity;
  reportScope?: ReportScope;
  comparePreviousPeriod?: boolean;
  includeZeroAccounts?: boolean;
  preparedBy?: string;
  approvedBy?: string;
  cityName?: string;
  ownerNote?: string | null;
}
