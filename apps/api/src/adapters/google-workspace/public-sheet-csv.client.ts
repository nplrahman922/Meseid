import type { GoogleWorkspaceApiResult } from "./google-workspace.types";

const SPREADSHEET_ID_REGEX = /^[a-zA-Z0-9_-]{20,120}$/;
const GID_REGEX = /^\d{1,20}$/;
const MAX_CSV_BYTES = 2 * 1024 * 1024; // 2 MB batas aman

/**
 * Parser CSV sesuai RFC-4180 (mendukung BOM UTF-8, koma dalam tanda kutip,
 * kutip ganda ter-escape `""`, serta newline di dalam nilai sel).
 */
export function parseRfc4180Csv(rawText: string): string[][] {
  const input = rawText.replace(/^\uFEFF/, "");
  if (!input.trim()) return [];

  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = "";
  let inQuotes = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i]!;
    if (inQuotes) {
      if (ch === '"') {
        const next = input[i + 1];
        if (next === '"') {
          currentField += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      currentRow.push(currentField);
      currentField = "";
    } else if (ch === "\r") {
      if (input[i + 1] === "\n") i++;
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = "";
    } else if (ch === "\n") {
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = "";
    } else {
      currentField += ch;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    rows.push(currentRow);
  }

  return rows;
}

export interface FetchPublicGoogleSheetCsvParams {
  spreadsheetId: string;
  sheetName?: string;
  gid?: string | null;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}

/**
 * Mengambil data CSV dari Google Sheets yang dibagikan publik/unlisted ("Siapa saja dengan link: Pelihat")
 * menggunakan endpoint resmi Google Visualization API dengan validasi anti-SSRF ketat.
 */
export async function fetchPublicGoogleSheetCsv(
  params: FetchPublicGoogleSheetCsvParams
): Promise<GoogleWorkspaceApiResult<string[][]>> {
  const id = (params.spreadsheetId || "").trim();
  if (!SPREADSHEET_ID_REGEX.test(id)) {
    return {
      ok: false,
      errorCode: "API_ERROR",
      errorMessage: "ID Google Sheets tidak valid.",
    };
  }

  const query = new URLSearchParams({ tqx: "out:csv" });
  if (params.sheetName?.trim()) {
    query.set("sheet", params.sheetName.trim());
  } else if (params.gid && GID_REGEX.test(params.gid.trim())) {
    query.set("gid", params.gid.trim());
  }

  const url = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(id)}/gviz/tq?${query.toString()}`;
  const fetcher = params.fetchFn ?? fetch;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), params.timeoutMs ?? 8_000);

  try {
    const res = await fetcher(url, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: { Accept: "text/csv, text/plain;q=0.9" },
    });

    // Pastikan redirect tidak keluar dari domain google.com
    if (res.url) {
      try {
        const finalHost = new URL(res.url).hostname.toLowerCase();
        const isGoogleHost =
          finalHost === "docs.google.com" ||
          finalHost.endsWith(".googleusercontent.com") ||
          finalHost === "accounts.google.com";
        if (!isGoogleHost) {
          return {
            ok: false,
            errorCode: "API_ERROR",
            errorMessage: "Redirect URL eksternal di luar Google ditolak demi keamanan.",
          };
        }
        if (finalHost === "accounts.google.com") {
          return {
            ok: false,
            errorCode: "NO_SCOPE",
            errorMessage:
              "Spreadsheet bersifat privat. Ubah akses berbagi menjadi 'Siapa saja yang memiliki link (Pelihat)' atau hubungkan lewat Google Drive.",
          };
        }
      } catch {
        // Abaikan jika mock fetch di unit test tidak mengisi res.url valid
      }
    }

    if (res.status === 404) {
      return {
        ok: false,
        errorCode: "NOT_FOUND_OR_TRASHED",
        errorMessage: "Spreadsheet tidak ditemukan atau telah dihapus.",
        statusCode: 404,
      };
    }

    if (res.status === 401 || res.status === 403) {
      return {
        ok: false,
        errorCode: "NO_SCOPE",
        errorMessage:
          "Akses ditolak. Pastikan Google Sheets dibagikan dengan izin 'Siapa saja yang memiliki link (Pelihat)'.",
        statusCode: res.status,
      };
    }

    if (!res.ok) {
      return {
        ok: false,
        errorCode: "API_ERROR",
        errorMessage: `Gagal mengambil data Google Sheets (HTTP ${res.status}).`,
        statusCode: res.status,
      };
    }

    const contentType = (res.headers.get("content-type") || "").toLowerCase();
    const rawText = await res.text();

    if (Buffer.byteLength(rawText, "utf8") > MAX_CSV_BYTES) {
      return {
        ok: false,
        errorCode: "API_ERROR",
        errorMessage: "Ukuran data Spreadsheet melebihi batas maksimal 2 MB.",
      };
    }

    const trimmedStart = rawText.trimStart().slice(0, 80).toLowerCase();
    if (
      contentType.includes("text/html") ||
      trimmedStart.startsWith("<!doctype") ||
      trimmedStart.startsWith("<html")
    ) {
      return {
        ok: false,
        errorCode: "NO_SCOPE",
        errorMessage:
          "Spreadsheet masih bersifat privat (Google meminta login). Aktifkan akses 'Siapa saja dengan link: Pelihat' atau hubungkan lewat Google Drive.",
      };
    }

    return { ok: true, data: parseRfc4180Csv(rawText) };
  } catch (err: any) {
    if (err?.name === "AbortError") {
      return {
        ok: false,
        errorCode: "API_ERROR",
        errorMessage: "Waktu koneksi ke Google Sheets habis (timeout). Silakan coba lagi.",
      };
    }
    return {
      ok: false,
      errorCode: "API_ERROR",
      errorMessage: err?.message || "Gagal mengambil data Google Sheets publik.",
    };
  } finally {
    clearTimeout(timeoutId);
  }
}
