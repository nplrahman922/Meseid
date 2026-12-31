import {
  ADMIN_RESTRICTED_ALLOWED_FORMATS,
  FILE_SECURITY_LIMITS,
  inspectFileNameAndMime,
  type InboundAccessMode,
  type SafeDocumentFormat,
} from "./file-security.policy";
import { inspectMagicBytes } from "./magic-bytes.inspector";
import { inspectOoxmlContainer, type ZipEntryMeta } from "./ooxml-container.inspector";
import { inspectPdfActiveContent } from "./pdf-safety.inspector";

export interface ValidatedInboundFile {
  ok: true;
  format: SafeDocumentFormat;
  safeFileName: string;
  sizeBytes: number;
  detectedImageMime?: "image/png" | "image/jpeg" | "image/webp";
  ooxmlEntries?: ZipEntryMeta[];
}

export interface RejectedInboundFile {
  ok: false;
  code: string;
  reason: string;
  userMessage: string;
  safeFileName: string;
  severity: "security" | "policy";
}

export type InboundFileValidationResult = ValidatedInboundFile | RejectedInboundFile;

/**
 * Koordinator Validasi Keamanan Lapis 1-3 untuk setiap file masuk (WA, Telegram, & Copilot Web).
 */
export function validateInboundFileAction(params: {
  buffer: Buffer;
  fileName?: string;
  mimeType?: string;
  accessMode: InboundAccessMode;
}): InboundFileValidationResult {
  const { buffer, fileName, mimeType, accessMode } = params;
  const maxBytes =
    accessMode === "admin_restricted"
      ? FILE_SECURITY_LIMITS.maxFileSizeBytesAdmin
      : FILE_SECURITY_LIMITS.maxFileSizeBytesAssistant;

  // Lapis 1: Nama berkas, MIME, ekstensi ganda, RLO, & allowlist/blocklist
  const nameCheck = inspectFileNameAndMime(fileName, mimeType);
  if (!nameCheck.ok || !nameCheck.claimedFormat) {
    return {
      ok: false,
      code: nameCheck.code || "FILE_REJECTED",
      reason: nameCheck.reason || "Berkas tidak diizinkan.",
      safeFileName: nameCheck.safeFileName,
      severity: nameCheck.isSecurityBlock ? "security" : "policy",
      userMessage: nameCheck.isSecurityBlock
        ? `Berkas '${nameCheck.safeFileName}' ditolak oleh sistem keamanan Meseid karena format tersebut berisiko (skrip, executable, macro, atau arsip terkompresi tidak diizinkan).`
        : `Format berkas '${nameCheck.safeFileName}' belum didukung. Format aman yang didukung: PDF, DOCX, XLSX, PPTX, CSV, TXT, MD, JSON, serta gambar PNG/JPG/WEBP.`,
    };
  }

  // Batas ukuran berkas
  if (buffer.length > maxBytes) {
    const maxMb = Math.round(maxBytes / (1024 * 1024));
    return {
      ok: false,
      code: "FILE_TOO_LARGE",
      reason: `Ukuran berkas (${buffer.length} byte) melebihi batas ${maxMb} MB.`,
      safeFileName: nameCheck.safeFileName,
      severity: "policy",
      userMessage: `Ukuran berkas '${nameCheck.safeFileName}' terlalu besar (maksimal ${maxMb} MB). Silakan kirim berkas yang lebih ringkas ya.`,
    };
  }

  // Pembatasan khusus Mode Admin Toko (pelanggan publik): hanya format baca-saja ringan
  if (
    accessMode === "admin_restricted" &&
    !ADMIN_RESTRICTED_ALLOWED_FORMATS.has(nameCheck.claimedFormat)
  ) {
    return {
      ok: false,
      code: "ADMIN_MODE_FORMAT_RESTRICTED",
      reason: `Format '${nameCheck.claimedFormat}' tidak dibuka untuk Mode Admin Toko terbatas.`,
      safeFileName: nameCheck.safeFileName,
      severity: "policy",
      userMessage:
        "Halo kak! Terima kasih sudah mengirimkan berkas. Format dokumen ini akan diteruskan langsung ke admin toko untuk dicek ya kak.",
    };
  }

  // Lapis 2: Magic Bytes & Signature biner asli
  const magicCheck = inspectMagicBytes(buffer, nameCheck.claimedFormat);
  if (!magicCheck.ok) {
    return {
      ok: false,
      code: magicCheck.code || "MAGIC_BYTES_REJECTED",
      reason: magicCheck.reason || "Tanda tangan biner berkas tidak valid.",
      safeFileName: nameCheck.safeFileName,
      severity: "security",
      userMessage: `Berkas '${nameCheck.safeFileName}' ditolak oleh sistem keamanan karena isi berkas tidak sesuai dengan format aslinya atau mengandung komponen berisiko.`,
    };
  }

  // Lapis 3: Inspeksi kontainer OOXML (anti-macro & anti-zip-bomb) & PDF active content
  let ooxmlEntries: ZipEntryMeta[] | undefined;
  if (
    nameCheck.claimedFormat === "docx" ||
    nameCheck.claimedFormat === "xlsx" ||
    nameCheck.claimedFormat === "pptx"
  ) {
    const ooxmlCheck = inspectOoxmlContainer(buffer, nameCheck.claimedFormat);
    if (!ooxmlCheck.ok) {
      return {
        ok: false,
        code: ooxmlCheck.code || "OOXML_SECURITY_BLOCKED",
        reason: ooxmlCheck.reason || "Kontainer dokumen ditolak demi keamanan.",
        safeFileName: nameCheck.safeFileName,
        severity: "security",
        userMessage: `Berkas '${nameCheck.safeFileName}' ditolak oleh sistem keamanan (terindikasi macro, skrip tertanam, atau struktur arsip tidak aman).`,
      };
    }
    ooxmlEntries = ooxmlCheck.entries;
  }

  if (nameCheck.claimedFormat === "pdf") {
    const pdfCheck = inspectPdfActiveContent(buffer);
    if (!pdfCheck.ok) {
      return {
        ok: false,
        code: pdfCheck.code || "PDF_ACTIVE_SCRIPT_BLOCKED",
        reason: pdfCheck.reason || "PDF mengandung skrip aktif berbahaya.",
        safeFileName: nameCheck.safeFileName,
        severity: "security",
        userMessage: `Berkas PDF '${nameCheck.safeFileName}' ditolak oleh sistem keamanan karena mengandung skrip atau aksi aktif berbahaya.`,
      };
    }
  }

  return {
    ok: true,
    format: nameCheck.claimedFormat,
    safeFileName: nameCheck.safeFileName,
    sizeBytes: buffer.length,
    detectedImageMime: magicCheck.detectedImageMime,
    ooxmlEntries,
  };
}
