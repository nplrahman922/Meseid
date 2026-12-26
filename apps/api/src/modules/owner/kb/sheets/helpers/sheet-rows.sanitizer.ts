import {
  MAX_CELL_LENGTH,
  MAX_FILTERED_PROMPT_ROWS,
  MAX_SNAPSHOT_ROWS,
} from "../kb-sheet.types";

const CONTROL_CHARS_REGEX = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const PROMPT_INJECTION_TOKEN_REGEX = /(<<\/?SYS>>|<\|im_start\|>|<\|im_end\|>|\[\/?SYSTEM\]|```)/gi;
const PLACEHOLDER_CELL_REGEX = /^(-|–|—|n\/a|null|\[isi[^\]]*\])$/i;

const STOP_WORDS = new Set([
  "yang", "dan", "di", "ke", "dari", "ada", "tidak", "gak", "ga", "nggak", "bisa",
  "mau", "tanya", "kak", "mas", "mbak", "bro", "min", "halo", "hai", "selamat",
  "pagi", "siang", "sore", "malam", "dong", "ya", "nih", "deh", "sih", "untuk",
  "buat", "atau", "kalau", "kalo", "berapa", "apa", "gimana", "bagaimana", "tolong",
  "saya", "aku", "kami", "kita", "anda", "kamu", "itu", "ini", "terima", "kasih",
  "the", "and", "for", "with", "are", "is", "can", "you", "have", "please",
]);

/**
 * Membersihkan nilai sel spreadsheet dari karakter kontrol, spasi berlebih,
 * dan delimiter yang berpotensi menjadi indirect prompt injection.
 */
export function sanitizeCellValue(value: unknown, maxLen = MAX_CELL_LENGTH): string {
  const cleaned = String(value ?? "")
    .replace(CONTROL_CHARS_REGEX, " ")
    .replace(PROMPT_INJECTION_TOKEN_REGEX, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, Math.max(10, maxLen - 3)).trimEnd()}...`;
}

/**
 * Menormalkan baris header: kolom kosong diberi nama `Kolom_N`, header duplikat diberi akhiran `(2)`.
 */
export function normalizeSheetHeaders(rawHeaderRow: string[]): string[] {
  const seen = new Map<string, number>();
  return rawHeaderRow.map((raw, idx) => {
    const base = sanitizeCellValue(raw, 80) || `Kolom_${idx + 1}`;
    const key = base.toLowerCase();
    const count = (seen.get(key) ?? 0) + 1;
    seen.set(key, count);
    return count === 1 ? base : `${base} (${count})`;
  });
}

function isEmptyOrPlaceholderCell(val: string): boolean {
  const trimmed = val.trim();
  if (!trimmed) return true;
  return PLACEHOLDER_CELL_REGEX.test(trimmed);
}

/**
 * Mengekstrak header & seluruh baris data terstruktur mulai dari `headerRowIndex` (1-based)
 * untuk keperluan pratinjau inspect sebelum pemilihan kolom.
 */
export function extractNormalizedTable(
  rawRows: string[][],
  headerRowIndex = 1
): { headers: string[]; rows: Record<string, string>[] } {
  if (!Array.isArray(rawRows) || rawRows.length === 0) {
    return { headers: [], rows: [] };
  }

  const zeroIdx = Math.max(0, Math.min(rawRows.length - 1, Math.floor(headerRowIndex) - 1));
  const rawHeader = rawRows[zeroIdx] || [];
  const maxCols = rawRows.slice(zeroIdx, zeroIdx + 25).reduce((m, r) => Math.max(m, r.length), rawHeader.length);
  const paddedHeader = Array.from({ length: maxCols }, (_, idx) => rawHeader[idx] ?? "");
  const headers = normalizeSheetHeaders(paddedHeader);

  const rows: Record<string, string>[] = [];
  for (let i = zeroIdx + 1; i < rawRows.length; i++) {
    const rawRow = rawRows[i];
    if (!Array.isArray(rawRow)) continue;

    const record: Record<string, string> = {};
    let hasAnyValue = false;
    for (let c = 0; c < headers.length; c++) {
      const colName = headers[c]!;
      const cellVal = sanitizeCellValue(rawRow[c] ?? "");
      record[colName] = cellVal;
      if (!isEmptyOrPlaceholderCell(cellVal)) {
        hasAnyValue = true;
      }
    }
    if (hasAnyValue) {
      rows.push(record);
    }
  }

  return { headers, rows };
}

export interface SanitizedSnapshotResult {
  ok: boolean;
  errorMessage?: string;
  availableColumns: string[];
  matchedSelectedColumns: string[];
  snapshotRows: Record<string, string>[];
  snapshotText: string;
  rowCount: number;
}

/**
 * Menerapkan Column Allowlist secara mutlak: hanya kolom yang dicentang Owner (`selectedColumns`)
 * yang boleh masuk ke `snapshotRows` dan `snapshotText`. Kolom rahasia dibuang sebelum disimpan/dikirim ke AI.
 */
export function buildSanitizedSnapshot(params: {
  rawRows: string[][];
  headerRowIndex?: number;
  selectedColumns: string[];
  maxRows?: number;
}): SanitizedSnapshotResult {
  const { headers, rows } = extractNormalizedTable(params.rawRows, params.headerRowIndex ?? 1);
  if (headers.length === 0) {
    return {
      ok: false,
      errorMessage: "Baris judul kolom (header) pada tab Spreadsheet kosong atau tidak ditemukan.",
      availableColumns: [],
      matchedSelectedColumns: [],
      snapshotRows: [],
      snapshotText: "",
      rowCount: 0,
    };
  }

  const headerLookup = new Map<string, string>();
  for (const h of headers) {
    headerLookup.set(h.toLowerCase(), h);
  }

  const matchedSelectedColumns: string[] = [];
  const seenSelected = new Set<string>();
  for (const col of params.selectedColumns || []) {
    const canonical = headerLookup.get(String(col || "").trim().toLowerCase());
    if (canonical && !seenSelected.has(canonical)) {
      seenSelected.add(canonical);
      matchedSelectedColumns.push(canonical);
    }
  }

  if (matchedSelectedColumns.length === 0) {
    return {
      ok: false,
      errorMessage:
        "Kolom terpilih tidak ditemukan pada tab Spreadsheet ini. Periksa kembali baris header atau pengaturan kolom.",
      availableColumns: headers,
      matchedSelectedColumns: [],
      snapshotRows: [],
      snapshotText: "",
      rowCount: 0,
    };
  }

  const limit = Math.max(1, Math.min(MAX_SNAPSHOT_ROWS, params.maxRows ?? MAX_SNAPSHOT_ROWS));
  const filteredRows: Record<string, string>[] = [];

  for (const row of rows) {
    if (filteredRows.length >= limit) break;
    const projected: Record<string, string> = {};
    let hasValidSelectedCell = false;

    for (const col of matchedSelectedColumns) {
      const val = row[col] ?? "";
      projected[col] = val;
      if (!isEmptyOrPlaceholderCell(val)) {
        hasValidSelectedCell = true;
      }
    }

    if (hasValidSelectedCell) {
      filteredRows.push(projected);
    }
  }

  const snapshotText = formatSheetRowsAsLines(filteredRows, matchedSelectedColumns);
  return {
    ok: true,
    availableColumns: headers,
    matchedSelectedColumns,
    snapshotRows: filteredRows,
    snapshotText,
    rowCount: filteredRows.length,
  };
}

/**
 * Memformat baris-baris yang sudah disaring menjadi daftar ringkas yang mudah dibaca LLM.
 */
export function formatSheetRowsAsLines(
  rows: Record<string, string>[],
  selectedColumns: string[]
): string {
  if (rows.length === 0) return "(Belum ada baris data valid)";
  return rows
    .map((row, idx) => {
      const pairs = selectedColumns
        .map((col) => {
          const val = (row[col] ?? "").trim();
          return val ? `${col}: ${val}` : "";
        })
        .filter(Boolean);
      return `${idx + 1}. ${pairs.join(" | ")}`;
    })
    .join("\n");
}

/**
 * Pra-filter relevansi berbasis kata kunci untuk Spreadsheet besar (> 50 baris)
 * agar token prompt tetap ringkas dan akurat pada model AI free-tier.
 */
export function filterRelevantSheetRows(
  rows: Record<string, string>[],
  queryText: string,
  maxRows = MAX_FILTERED_PROMPT_ROWS
): { rows: Record<string, string>[]; wasFiltered: boolean } {
  if (rows.length <= maxRows) {
    return { rows, wasFiltered: false };
  }

  const tokens = Array.from(
    new Set(
      (queryText || "")
        .toLowerCase()
        .replace(/[^a-z0-9\s]/gi, " ")
        .split(/\s+/)
        .filter((t) => t.length >= 2 && !STOP_WORDS.has(t))
    )
  );

  if (tokens.length === 0) {
    return { rows: rows.slice(0, Math.min(20, maxRows)), wasFiltered: true };
  }

  const scored = rows.map((row, index) => {
    const haystack = Object.values(row).join(" ").toLowerCase();
    const words = new Set(haystack.replace(/[^a-z0-9\s]/gi, " ").split(/\s+/));
    let score = 0;
    for (const token of tokens) {
      if (words.has(token)) score += 3;
      else if (haystack.includes(token)) score += 1;
    }
    return { row, score, index };
  });

  const matched = scored
    .filter((item) => item.score > 0)
    .sort((a, b) => (b.score !== a.score ? b.score - a.score : a.index - b.index));

  if (matched.length === 0) {
    return { rows: rows.slice(0, Math.min(20, maxRows)), wasFiltered: true };
  }

  return {
    rows: matched.slice(0, maxRows).map((m) => m.row),
    wasFiltered: true,
  };
}
