export type GoogleWorkspaceErrorCode =
  | "NOT_CONNECTED"
  | "NO_SCOPE"
  | "TOKEN_INVALID"
  | "NOT_FOUND_OR_TRASHED"
  | "API_ERROR";

export interface GoogleWorkspaceApiResult<T> {
  ok: boolean;
  data?: T;
  errorCode?: GoogleWorkspaceErrorCode;
  errorMessage?: string;
  statusCode?: number;
}

export interface OwnerWorkspaceAuthContext {
  accessToken: string;
  driveRootFolderId: string | null;
}

export interface DriveFileMetadata {
  id: string;
  name: string;
  mimeType: string;
  trashed?: boolean;
  parents?: string[];
  webViewLink?: string;
}

export interface SheetTabInitSpec {
  sheetId: number;
  title: string;
  headerRowValues: string[];
  bannerTitle: string;
  bannerSubtitle: string;
  frozenRows?: number;
  protectedRanges?: ProtectedRangeInput[];
  namedRanges?: NamedRangeInput[];
}

export interface ProtectedRangeInput {
  sheetId: number;
  startRowIndex: number;
  endRowIndex?: number;
  startColumnIndex: number;
  endColumnIndex?: number;
  description: string;
  warningOnly?: boolean;
}

export interface NamedRangeInput {
  name: string;
  sheetId: number;
  startRowIndex: number;
  endRowIndex: number;
  startColumnIndex: number;
  endColumnIndex: number;
}

export interface CreatedSpreadsheetResult {
  spreadsheetId: string;
  spreadsheetUrl: string;
  sheets: Array<{ sheetId: number; title: string }>;
}

export interface DeveloperMetadataMatch {
  metadataId: number;
  metadataKey: string;
  metadataValue: string;
  sheetId: number;
  startIndex: number;
  endIndex: number;
}
