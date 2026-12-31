import { FILE_SECURITY_LIMITS, type SafeDocumentFormat } from "../security/file-security.policy";

export interface PlainTextParseResult {
  ok: boolean;
  extractedText: string;
  rowOrLineCount: number;
  warning?: string;
}

function stripControlChars(input: string): string {
  return input
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "")
    .trim();
}

function parseDelimitedLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function parseDelimitedToMarkdown(raw: string, delimiter: "," | "\t"): PlainTextParseResult {
  const lines = stripControlChars(raw)
    .split("\n")
    .map((l) => l.trimEnd())
    .filter((l) => l.length > 0);

  if (lines.length === 0) {
    return { ok: false, extractedText: "", rowOrLineCount: 0, warning: "Berkas tabel kosong." };
  }

  const limitedLines = lines.slice(0, FILE_SECURITY_LIMITS.maxCsvRows);
  const rows = limitedLines.map((line) =>
    parseDelimitedLine(line, delimiter)
      .slice(0, FILE_SECURITY_LIMITS.maxCsvCols)
      .map((cell) => cell.replace(/\|/g, "\\|").replace(/\s+/g, " ").trim())
  );

  const colCount = Math.max(1, ...rows.map((r) => r.length));
  const norm = rows.map((r) => {
    const padded = Array.from({ length: colCount }, (_, i) => r[i] ?? "");
    return `| ${padded.join(" | ")} |`;
  });
  const sep = `| ${Array.from({ length: colCount }, () => "---").join(" | ")} |`;
  const table = [norm[0]!, sep, ...norm.slice(1)].join("\n");
  const truncatedNote =
    lines.length > FILE_SECURITY_LIMITS.maxCsvRows
      ? `\n\n[Catatan: Ditampilkan ${FILE_SECURITY_LIMITS.maxCsvRows} dari total ${lines.length} baris.]`
      : "";

  return {
    ok: true,
    extractedText: `${table}${truncatedNote}`,
    rowOrLineCount: lines.length,
  };
}

function parseJsonSafe(raw: string): PlainTextParseResult {
  const cleaned = stripControlChars(raw);
  if (!cleaned) {
    return { ok: false, extractedText: "", rowOrLineCount: 0, warning: "Berkas JSON kosong." };
  }
  try {
    const parsed = JSON.parse(cleaned);
    const formatted = JSON.stringify(parsed, null, 2);
    return {
      ok: formatted.length > 0,
      extractedText: formatted,
      rowOrLineCount: formatted.split("\n").length,
    };
  } catch {
    return {
      ok: false,
      extractedText: "",
      rowOrLineCount: 0,
      warning: "Struktur JSON tidak valid sehingga tidak dapat dibaca.",
    };
  }
}

/**
 * Parser deterministik murni (tanpa eval/eksekusi) untuk TXT, MD, CSV, TSV, dan JSON.
 */
export function parsePlainTextDeterministic(
  buffer: Buffer,
  format: Extract<SafeDocumentFormat, "txt" | "md" | "csv" | "tsv" | "json">
): PlainTextParseResult {
  const raw = buffer.toString("utf8");
  if (format === "csv") return parseDelimitedToMarkdown(raw, ",");
  if (format === "tsv") return parseDelimitedToMarkdown(raw, "\t");
  if (format === "json") return parseJsonSafe(raw);

  const cleaned = stripControlChars(raw);
  return {
    ok: cleaned.length > 0,
    extractedText: cleaned,
    rowOrLineCount: cleaned ? cleaned.split("\n").length : 0,
  };
}
