import ExcelJS from "exceljs";
import mammoth from "mammoth";
import { extractText } from "unpdf";

export type InboundDocFormat = "pdf" | "docx" | "xlsx" | "image" | "unknown";

export interface InboundExtractionResult {
  ok: boolean;
  format: InboundDocFormat;
  method: "deterministic" | "vision_fallback" | "unsupported";
  requiresVisionOcr: boolean;
  extractedText: string;
  pageOrSheetCount?: number;
  warning?: string;
}

const PDF_MIME = "application/pdf";
const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export function detectInboundFormat(mimeType?: string, fileName?: string): InboundDocFormat {
  const m = (mimeType || "").toLowerCase();
  const f = (fileName || "").toLowerCase();
  if (m.startsWith("image/") || /\.(png|jpe?g|webp|gif|bmp)$/i.test(f)) return "image";
  if (m === PDF_MIME || f.endsWith(".pdf")) return "pdf";
  if (m === DOCX_MIME || m.includes("wordprocessingml") || f.endsWith(".docx")) return "docx";
  if (m === XLSX_MIME || m.includes("spreadsheetml") || f.endsWith(".xlsx")) return "xlsx";
  return "unknown";
}

function cellToString(val: any): string {
  if (val === null || val === undefined) return "";
  if (typeof val === "object") {
    if ("result" in val && val.result !== undefined) return String(val.result);
    if ("text" in val && val.text !== undefined) return String(val.text);
    if (Array.isArray(val.richText)) return val.richText.map((r: any) => r.text || "").join("");
    if (val instanceof Date) return val.toISOString().slice(0, 10);
  }
  return String(val).replace(/\s+/g, " ").trim();
}

async function parseXlsxDeterministic(buffer: Buffer): Promise<InboundExtractionResult> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as any);
  const parts: string[] = [];
  const maxRows = 250;

  for (const ws of wb.worksheets) {
    const rows: string[][] = [];
    ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (rowNumber > maxRows) return;
      const vals = Array.isArray(row.values) ? row.values.slice(1).map(cellToString) : [];
      if (vals.some((v) => v.length > 0)) rows.push(vals);
    });
    if (rows.length === 0) continue;

    const colCount = Math.max(...rows.map((r) => r.length));
    const norm = rows.map((r) => {
      const padded = Array.from({ length: colCount }, (_, i) => r[i] ?? "");
      return `| ${padded.join(" | ")} |`;
    });
    const sep = `| ${Array.from({ length: colCount }, () => "---").join(" | ")} |`;
    const table = [norm[0]!, sep, ...norm.slice(1)].join("\n");
    parts.push(`### Sheet: ${ws.name}\n${table}`);
  }

  return {
    ok: parts.length > 0,
    format: "xlsx",
    method: "deterministic",
    requiresVisionOcr: false,
    extractedText: parts.join("\n\n"),
    pageOrSheetCount: wb.worksheets.length,
  };
}

async function parseDocxDeterministic(buffer: Buffer): Promise<InboundExtractionResult> {
  const result = await mammoth.extractRawText({ buffer });
  const text = (result.value || "").replace(/\r\n/g, "\n").trim();
  return {
    ok: text.length > 0,
    format: "docx",
    method: "deterministic",
    requiresVisionOcr: false,
    extractedText: text,
    pageOrSheetCount: 1,
  };
}

async function parsePdfDeterministic(buffer: Buffer): Promise<InboundExtractionResult> {
  const { totalPages, text } = await extractText(new Uint8Array(buffer), { mergePages: false });
  const pages = Array.isArray(text) ? text : [String(text || "")];
  const combined = pages
    .map((p, idx) => (pages.length > 1 ? `[Halaman ${idx + 1}]\n${p.trim()}` : p.trim()))
    .filter(Boolean)
    .join("\n\n")
    .trim();

  const nonWsCount = combined.replace(/\s+/g, "").length;
  if (nonWsCount < 15) {
    return {
      ok: false,
      format: "pdf",
      method: "vision_fallback",
      requiresVisionOcr: true,
      extractedText: "",
      pageOrSheetCount: totalPages,
      warning: "PDF tidak memiliki lapisan teks yang cukup (kemungkinan hasil scan gambar); dialihkan ke Vision OCR.",
    };
  }

  return {
    ok: true,
    format: "pdf",
    method: "deterministic",
    requiresVisionOcr: false,
    extractedText: combined,
    pageOrSheetCount: totalPages,
  };
}

/**
 * Mengekstrak teks/tabel terstruktur dari lampiran `.pdf` teks, `.docx`, `.xlsx` secara deterministik
 * TANPA Vision LLM; hanya gambar (`image/*`) atau PDF hasil scan tanpa teks yang jatuh ke Vision (`TC-MCP-60`).
 */
export async function extractInboundDocumentText(params: {
  buffer: Buffer | Uint8Array;
  mimeType?: string;
  fileName?: string;
}): Promise<InboundExtractionResult> {
  const format = detectInboundFormat(params.mimeType, params.fileName);
  const buf = Buffer.isBuffer(params.buffer) ? params.buffer : Buffer.from(params.buffer);

  if (format === "image") {
    return {
      ok: false,
      format: "image",
      method: "vision_fallback",
      requiresVisionOcr: true,
      extractedText: "",
    };
  }

  if (format === "xlsx") return parseXlsxDeterministic(buf);
  if (format === "docx") return parseDocxDeterministic(buf);
  if (format === "pdf") return parsePdfDeterministic(buf);

  return {
    ok: false,
    format: "unknown",
    method: "unsupported",
    requiresVisionOcr: false,
    extractedText: "",
    warning: "Format berkas tidak dikenali.",
  };
}
