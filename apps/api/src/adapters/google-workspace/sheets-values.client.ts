import { classifyWorkspaceHttpError } from "./workspace-auth.helper";
import type { GoogleWorkspaceApiResult } from "./google-workspace.types";

const SHEETS_API_BASE = "https://sheets.googleapis.com/v4/spreadsheets";

/**
 * Membaca rentang sel (mis. `Buku_Kas!A5:Z5`) dari Google Sheets API v4.
 */
export async function getSheetValues(
  accessToken: string,
  spreadsheetId: string,
  range: string,
  valueRenderOption: "FORMATTED_VALUE" | "UNFORMATTED_VALUE" | "FORMULA" = "FORMATTED_VALUE"
): Promise<GoogleWorkspaceApiResult<string[][]>> {
  const url = `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}?valueRenderOption=${valueRenderOption}`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    const errText = await res.text();
    return {
      ok: false,
      errorCode: classifyWorkspaceHttpError(res.status, errText),
      errorMessage: errText,
      statusCode: res.status,
    };
  }

  const json = (await res.json()) as { values?: any[][] };
  const rows = Array.isArray(json.values)
    ? json.values.map((r) => (Array.isArray(r) ? r.map((c) => String(c ?? "")) : []))
    : [];
  return { ok: true, data: rows };
}

/**
 * Menulis banyak rentang sel sekaligus menggunakan `USER_ENTERED` agar rumus Excel/Sheets dievaluasi.
 */
export async function batchUpdateSheetValues(
  accessToken: string,
  spreadsheetId: string,
  data: Array<{ range: string; values: Array<Array<string | number | boolean | null>> }>
): Promise<GoogleWorkspaceApiResult<{ totalUpdatedCells: number }>> {
  const url = `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      valueInputOption: "USER_ENTERED",
      data,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    return {
      ok: false,
      errorCode: classifyWorkspaceHttpError(res.status, errText),
      errorMessage: errText,
      statusCode: res.status,
    };
  }

  const json = (await res.json()) as { totalUpdatedCells?: number };
  return { ok: true, data: { totalUpdatedCells: json.totalUpdatedCells ?? 0 } };
}

/**
 * Mengosongkan rentang sel lama di Google Sheets sebelum menulis ulang data laporan utuh.
 */
export async function clearSheetRange(
  accessToken: string,
  spreadsheetId: string,
  range: string
): Promise<GoogleWorkspaceApiResult<{ clearedRange: string }>> {
  const url = `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}:clear`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({}),
  });
  if (!res.ok) {
    const errText = await res.text();
    return {
      ok: false,
      errorCode: classifyWorkspaceHttpError(res.status, errText),
      errorMessage: errText,
      statusCode: res.status,
    };
  }
  const json = (await res.json()) as { clearedRange?: string };
  return { ok: true, data: { clearedRange: json.clearedRange || range } };
}
