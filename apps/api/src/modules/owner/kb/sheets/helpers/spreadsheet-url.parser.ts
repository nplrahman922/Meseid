const SPREADSHEET_ID_REGEX = /^[a-zA-Z0-9_-]{20,120}$/;
const GID_REGEX = /^\d{1,20}$/;

export interface ParsedGoogleSpreadsheetRef {
  spreadsheetId: string;
  gid: string | null;
  canonicalUrl: string;
}

/**
 * Mengekstrak & memvalidasi ID Google Sheets serta GID tab secara ketat (anti-SSRF).
 * Hanya menerima ID valid mentah atau tautan resmi `https://docs.google.com/spreadsheets/d/<id>`.
 */
export function parseGoogleSpreadsheetInput(rawInput: string): ParsedGoogleSpreadsheetRef {
  const trimmed = (rawInput || "").trim();
  if (!trimmed) {
    throw new Error("Tautan atau ID Google Sheets wajib diisi.");
  }

  // Izinkan ID spreadsheet mentah tanpa URL
  if (!trimmed.includes("/") && !trimmed.includes(":")) {
    if (!SPREADSHEET_ID_REGEX.test(trimmed)) {
      throw new Error("Format ID Google Sheets tidak valid.");
    }
    return {
      spreadsheetId: trimmed,
      gid: null,
      canonicalUrl: `https://docs.google.com/spreadsheets/d/${trimmed}/edit`,
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error("Format URL Google Sheets tidak valid.");
  }

  if (parsed.protocol !== "https:") {
    throw new Error("Tautan Google Sheets wajib menggunakan protokol HTTPS.");
  }

  if (parsed.username || parsed.password || parsed.port) {
    throw new Error("Tautan Google Sheets tidak valid.");
  }

  const host = parsed.hostname.toLowerCase();
  if (host !== "docs.google.com") {
    throw new Error(
      "Hanya tautan resmi Google Sheets (https://docs.google.com/spreadsheets/d/...) yang diizinkan."
    );
  }

  // Mendukung /spreadsheets/d/<id> dan /spreadsheets/u/0/d/<id>
  const pathMatch = parsed.pathname.match(/^\/spreadsheets\/(?:u\/\d+\/)?d\/([a-zA-Z0-9_-]+)/);
  if (!pathMatch || !SPREADSHEET_ID_REGEX.test(pathMatch[1]!)) {
    throw new Error(
      "ID Spreadsheet tidak ditemukan pada tautan. Gunakan tautan seperti https://docs.google.com/spreadsheets/d/<ID>/edit."
    );
  }

  const spreadsheetId = pathMatch[1]!;
  let gid: string | null = null;

  const queryGid = parsed.searchParams.get("gid")?.trim();
  if (queryGid && GID_REGEX.test(queryGid)) {
    gid = queryGid;
  } else if (parsed.hash) {
    const hashMatch = parsed.hash.match(/gid=(\d{1,20})/);
    if (hashMatch && GID_REGEX.test(hashMatch[1]!)) {
      gid = hashMatch[1]!;
    }
  }

  const canonicalUrl = gid
    ? `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit#gid=${gid}`
    : `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;

  return { spreadsheetId, gid, canonicalUrl };
}
