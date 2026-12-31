import ExcelJS from "exceljs";
import mammoth from "mammoth";
import { extractText } from "unpdf";
import {
  FILE_SECURITY_LIMITS,
  inspectFileNameAndMime,
  type InboundAccessMode,
  type SafeDocumentFormat,
} from "../security/file-security.policy";
import { validateInboundFileAction } from "../security/validate-inbound-file.action";
import { parsePlainTextDeterministic } from "./plain-text.parser";
import { parsePptxDeterministic } from "./pptx.parser";

export type InboundDocFormat = SafeDocumentFormat | "unknown";

export interface InboundExtractionResult {
  ok: boolean;
  format: InboundDocFormat;
  method: "deterministic" | "vision_fallback" | "unsupported" | "security_blocked";
  requiresVisionOcr: boolean;
  extractedText: string;
  safeFileName?: string;
  detectedImageMime?: "image/png" | "image/jpeg" | "image/webp";
  pageOrSheetCount?: number;
  warning?: string;
  securityBlocked?: boolean;
  securityCode?: string;
  securityReason?: string;
  userRejectionMessage?: string;
}

export function detectInboundFormat(mimeType?: string, fileName?: string): InboundDocFormat {
  const check = inspectFileNameAndMime(fileName, mimeType);
  if (!check.ok || !check.claimedFormat) return "unknown";
  return check.claimedFormat;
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

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("PARSER_TIMEOUT")), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function parseXlsxDeterministic(buffer: Buffer): Promise<InboundExtractionResult> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as any);
  const parts: string[] = [];
  const sheets = wb.worksheets.slice(0, FILE_SECURITY_LIMITS.maxXlsxSheets);

  for (const ws of sheets) {
    const rows: string[][] = [];
    ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (rowNumber > FILE_SECURITY_LIMITS.maxXlsxRowsPerSheet) return;
      const vals = Array.isArray(row.values) ? row.values.slice(1).map(cellToString) : [];
      if (vals.some((v) => v.length > 0)) rows.push(vals);
    });
    if (rows.length === 0) continue;

    const colCount = Math.min(30, Math.max(...rows.map((r) => r.length)));
    const norm = rows.map((r) => {
      const padded = Array.from({ length: colCount }, (_, i) => (r[i] ?? "").replace(/\|/g, "\\|"));
      return `| ${padded.join(" | ")} |`;
    });
    const sep = `| ${Array.from({ length: colCount }, () => "---").join(" | ")} |`;
    parts.push(`### Sheet: ${ws.name}\n${[norm[0]!, sep, ...norm.slice(1)].join("\n")}`);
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
  const rawPages = Array.isArray(text) ? text : [String(text || "")];
  const boundedPages = rawPages.slice(0, FILE_SECURITY_LIMITS.maxPdfPages);
  const combined = boundedPages
    .map((p, idx) => (boundedPages.length > 1 ? `[Halaman ${idx + 1}]\n${p.trim()}` : p.trim()))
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
      warning: "PDF tidak memiliki lapisan teks yang cukup (kemungkinan hasil scan gambar).",
    };
  }

  const pageNote =
    totalPages > FILE_SECURITY_LIMITS.maxPdfPages
      ? `\n\n[Catatan: Ditampilkan ${FILE_SECURITY_LIMITS.maxPdfPages} dari total ${totalPages} halaman.]`
      : "";

  return {
    ok: true,
    format: "pdf",
    method: "deterministic",
    requiresVisionOcr: false,
    extractedText: `${combined}${pageNote}`,
    pageOrSheetCount: totalPages,
  };
}

/**
 * Koordinator ekstraksi dokumen aman (Lapis 1-4): validasi keamanan ketat terlebih dahulu,
 * lalu ekstraksi teks/tabel deterministik dengan batas ukuran, halaman/baris, dan timeout 10 detik.
 */
export async function extractInboundDocumentText(params: {
  buffer: Buffer | Uint8Array;
  mimeType?: string;
  fileName?: string;
  accessMode?: InboundAccessMode;
}): Promise<InboundExtractionResult> {
  const buf = Buffer.isBuffer(params.buffer) ? params.buffer : Buffer.from(params.buffer);
  const accessMode = params.accessMode ?? "assistant";

  const validation = validateInboundFileAction({
    buffer: buf,
    fileName: params.fileName,
    mimeType: params.mimeType,
    accessMode,
  });

  if (!validation.ok) {
    return {
      ok: false,
      format: "unknown",
      method: validation.severity === "security" ? "security_blocked" : "unsupported",
      requiresVisionOcr: false,
      extractedText: "",
      safeFileName: validation.safeFileName,
      warning: validation.reason,
      securityBlocked: validation.severity === "security",
      securityCode: validation.code,
      securityReason: validation.reason,
      userRejectionMessage: validation.userMessage,
    };
  }

  if (validation.format === "image") {
    return {
      ok: false,
      format: "image",
      method: "vision_fallback",
      requiresVisionOcr: true,
      extractedText: "",
      safeFileName: validation.safeFileName,
      detectedImageMime: validation.detectedImageMime,
    };
  }

  const runParse = async (): Promise<InboundExtractionResult> => {
    switch (validation.format) {
      case "xlsx":
        return await parseXlsxDeterministic(buf);
      case "docx":
        return await parseDocxDeterministic(buf);
      case "pdf":
        return await parsePdfDeterministic(buf);
      case "pptx": {
        const res = parsePptxDeterministic(buf, validation.ooxmlEntries || []);
        return {
          ok: res.ok,
          format: "pptx",
          method: "deterministic",
          requiresVisionOcr: false,
          extractedText: res.extractedText,
          pageOrSheetCount: res.slideCount,
          warning: res.warning,
        };
      }
      case "txt":
      case "md":
      case "csv":
      case "tsv":
      case "json": {
        const res = parsePlainTextDeterministic(buf, validation.format);
        return {
          ok: res.ok,
          format: validation.format,
          method: "deterministic",
          requiresVisionOcr: false,
          extractedText: res.extractedText,
          pageOrSheetCount: res.rowOrLineCount,
          warning: res.warning,
        };
      }
    }
  };

  try {
    const parsed = await withTimeout(runParse(), FILE_SECURITY_LIMITS.parserTimeoutMs);
    return { ...parsed, safeFileName: validation.safeFileName };
  } catch (err: any) {
    const isTimeout = err?.message === "PARSER_TIMEOUT";
    return {
      ok: false,
      format: validation.format,
      method: "unsupported",
      requiresVisionOcr: false,
      extractedText: "",
      safeFileName: validation.safeFileName,
      warning: isTimeout
        ? "Waktu pembacaan dokumen melebihi batas aman (10 detik)."
        : `Gagal membaca isi dokumen: ${err?.message || "format rusak"}`,
    };
  }
}
