export type KbSheetSourceMode = "google_drive" | "public_url";
export type KbSheetSyncStatus = "pending" | "synced" | "error";

export const FREE_MAX_LIVE_SHEETS = 2;
export const PRO_MAX_LIVE_SHEETS = 10;
export const DEFAULT_SYNC_TTL_SECONDS = 180;
export const MIN_SYNC_TTL_SECONDS = 60;
export const MAX_SYNC_TTL_SECONDS = 86400;
export const MAX_SNAPSHOT_ROWS = 1000;
export const MAX_FULL_PROMPT_ROWS = 50;
export const MAX_FILTERED_PROMPT_ROWS = 40;
export const MAX_CELL_LENGTH = 300;
export const MAX_HEADER_ROW_INDEX = 20;

export interface KbSheetSourceRecord {
  id: string;
  owner_id: string;
  category: string;
  title: string;
  source_mode: KbSheetSourceMode;
  spreadsheet_id: string;
  spreadsheet_url: string | null;
  sheet_name: string;
  sheet_gid: string | null;
  header_row_index: number;
  available_columns: string[];
  selected_columns: string[];
  is_internal: boolean;
  is_active: boolean;
  visibility_scope?: "root" | "sub_persona_only";
  sub_persona_ids?: string[];
  ai_instructions: string | null;
  sync_ttl_seconds: number;
  row_count: number;
  snapshot_rows: Record<string, string>[];
  snapshot_text: string;
  sync_status: KbSheetSyncStatus;
  last_synced_at: Date | string | null;
  last_sync_error: string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

export interface KbSheetSummaryDto {
  id: string;
  category: string;
  title: string;
  source_mode: KbSheetSourceMode;
  spreadsheet_id: string;
  spreadsheet_url: string | null;
  sheet_name: string;
  sheet_gid: string | null;
  header_row_index: number;
  available_columns: string[];
  selected_columns: string[];
  is_internal: boolean;
  is_active: boolean;
  visibility_scope?: "root" | "sub_persona_only";
  sub_persona_ids?: string[];
  ai_instructions: string | null;
  sync_ttl_seconds: number;
  row_count: number;
  preview_rows: Record<string, string>[];
  sync_status: KbSheetSyncStatus;
  last_synced_at: string | null;
  last_sync_error: string | null;
  created_at: string;
  updated_at: string;
}

export interface KbSheetQuotaInfo {
  used: number;
  limit: number;
  tier: "free" | "pro";
}

export interface KbSheetPickerConfigResult {
  pickerEnabled: boolean;
  hasDriveScope: boolean;
  apiKey: string | null;
  appId: string | null;
  accessToken: string | null;
}

export interface InspectKbSheetInput {
  sourceMode: KbSheetSourceMode;
  spreadsheetUrlOrId: string;
  sheetName?: string;
  sheetGid?: string;
  headerRowIndex?: number;
}

export interface InspectKbSheetResult {
  spreadsheetId: string;
  spreadsheetTitle: string;
  spreadsheetUrl: string;
  sheets: Array<{ title: string; gid: string | null }>;
  activeSheetName: string;
  activeSheetGid: string | null;
  headerRowIndex: number;
  headers: string[];
  previewRows: Record<string, string>[];
  totalValidRows: number;
}

export interface CreateDriveKbSheetInput {
  title: string;
  sheetName?: string;
  headers?: string[];
  initialRows?: string[][];
}

export interface CreateDriveKbSheetResult {
  spreadsheetId: string;
  title: string;
  webViewLink: string;
  sheetName: string;
}

export interface CreateKbSheetInput {
  title: string;
  category?: string;
  sourceMode: KbSheetSourceMode;
  spreadsheetUrlOrId: string;
  sheetName?: string;
  sheetGid?: string;
  headerRowIndex?: number;
  selectedColumns: string[];
  isInternal?: boolean;
  isActive?: boolean;
  visibilityScope?: "root" | "sub_persona_only";
  subPersonaIds?: string[];
  aiInstructions?: string | null;
  syncTtlSeconds?: number;
}

export interface UpdateKbSheetInput {
  title?: string;
  category?: string;
  sheetName?: string;
  sheetGid?: string | null;
  headerRowIndex?: number;
  selectedColumns?: string[];
  isInternal?: boolean;
  isActive?: boolean;
  visibilityScope?: "root" | "sub_persona_only";
  subPersonaIds?: string[];
  aiInstructions?: string | null;
  syncTtlSeconds?: number;
}

export function parseJsonbArray<T = any>(value: unknown): T[] {
  if (Array.isArray(value)) return value as T[];
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) return parsed as T[];
      } catch {
        return [];
      }
    }
  }
  return [];
}

export function toKbSheetSummaryDto(row: KbSheetSourceRecord): KbSheetSummaryDto {
  const snapshotRows = parseJsonbArray<Record<string, string>>(row.snapshot_rows);
  const availableColumns = parseJsonbArray<string>(row.available_columns);
  const selectedColumns = parseJsonbArray<string>(row.selected_columns);
  return {
    id: row.id,
    category: row.category,
    title: row.title,
    source_mode: row.source_mode,
    spreadsheet_id: row.spreadsheet_id,
    spreadsheet_url: row.spreadsheet_url ?? `https://docs.google.com/spreadsheets/d/${row.spreadsheet_id}/edit`,
    sheet_name: row.sheet_name,
    sheet_gid: row.sheet_gid ?? null,
    header_row_index: row.header_row_index ?? 1,
    available_columns: availableColumns,
    selected_columns: selectedColumns,
    is_internal: Boolean(row.is_internal),
    is_active: Boolean(row.is_active),
    visibility_scope: row.visibility_scope === "sub_persona_only" ? "sub_persona_only" : "root",
    sub_persona_ids: Array.isArray(row.sub_persona_ids) ? row.sub_persona_ids : [],
    ai_instructions: row.ai_instructions ?? null,
    sync_ttl_seconds: row.sync_ttl_seconds ?? DEFAULT_SYNC_TTL_SECONDS,
    row_count: Number(row.row_count ?? snapshotRows.length),
    preview_rows: snapshotRows.slice(0, 5),
    sync_status: row.sync_status,
    last_synced_at: row.last_synced_at ? new Date(row.last_synced_at).toISOString() : null,
    last_sync_error: row.last_sync_error ?? null,
    created_at: new Date(row.created_at).toISOString(),
    updated_at: new Date(row.updated_at).toISOString(),
  };
}
