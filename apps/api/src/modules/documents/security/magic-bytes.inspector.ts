import type { SafeDocumentFormat } from "./file-security.policy";

export interface MagicByteCheckResult {
  ok: boolean;
  code?: string;
  reason?: string;
  detectedImageMime?: "image/png" | "image/jpeg" | "image/webp";
}

function startsWithBytes(buf: Buffer, sig: number[], offset = 0): boolean {
  if (buf.length < offset + sig.length) return false;
  for (let i = 0; i < sig.length; i++) {
    if (buf[offset + i] !== sig[i]) return false;
  }
  return true;
}

/**
 * Memindai header biner berbahaya (EXE/DLL/ELF/Mach-O/OLE2/Archive/Shebang/HTML/SVG/PHP).
 */
function detectDangerousBinarySignature(buf: Buffer): string | null {
  if (startsWithBytes(buf, [0x4d, 0x5a])) return "Windows PE/Executable (MZ)";
  if (startsWithBytes(buf, [0x7f, 0x45, 0x4c, 0x46])) return "Linux ELF binary";
  if (
    startsWithBytes(buf, [0xfe, 0xed, 0xfa, 0xce]) ||
    startsWithBytes(buf, [0xce, 0xfa, 0xed, 0xfe]) ||
    startsWithBytes(buf, [0xfe, 0xed, 0xfa, 0xcf]) ||
    startsWithBytes(buf, [0xcf, 0xfa, 0xed, 0xfe]) ||
    startsWithBytes(buf, [0xca, 0xfe, 0xba, 0xbe])
  ) {
    return "Mach-O / Java Class binary";
  }
  if (startsWithBytes(buf, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) {
    return "Legacy OLE2 binary (DOC/XLS/MSI)";
  }
  if (startsWithBytes(buf, [0x52, 0x61, 0x72, 0x21])) return "Arsip RAR";
  if (startsWithBytes(buf, [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c])) return "Arsip 7-Zip";
  if (startsWithBytes(buf, [0x1f, 0x8b])) return "Arsip GZIP";

  const headText = buf.subarray(0, Math.min(buf.length, 256)).toString("utf8").trimStart();
  if (headText.startsWith("#!")) return "Skrip executable (shebang #!)";
  if (/^<\?php\b/i.test(headText)) return "Skrip PHP";
  if (/^<svg\b/i.test(headText) || /<svg[\s>]/i.test(headText.slice(0, 128))) {
    return "Gambar vektor aktif SVG";
  }
  if (/^<!doctype\s+html\b|^<html\b|^<script\b/i.test(headText)) {
    return "Dokumen HTML/Script aktif";
  }
  return null;
}

/**
 * Lapis 2: Memverifikasi kesesuaian header biner (magic bytes) dengan format yang diklaim.
 */
export function inspectMagicBytes(
  buf: Buffer,
  claimedFormat: SafeDocumentFormat
): MagicByteCheckResult {
  if (!buf || buf.length === 0) {
    return { ok: false, code: "EMPTY_FILE", reason: "Berkas kosong (0 byte)." };
  }

  const dangerousSig = detectDangerousBinarySignature(buf);
  if (dangerousSig) {
    return {
      ok: false,
      code: "MALICIOUS_MAGIC_BYTES",
      reason: `Isi biner berkas terdeteksi sebagai ${dangerousSig} dan ditolak demi keamanan.`,
    };
  }

  if (claimedFormat === "pdf") {
    const headerSlice = buf.subarray(0, Math.min(buf.length, 32)).toString("latin1");
    if (!headerSlice.includes("%PDF-")) {
      return {
        ok: false,
        code: "MAGIC_MISMATCH_PDF",
        reason: "Header berkas bukan PDF yang valid (%PDF- tidak ditemukan).",
      };
    }
    return { ok: true };
  }

  if (claimedFormat === "docx" || claimedFormat === "xlsx" || claimedFormat === "pptx") {
    if (!startsWithBytes(buf, [0x50, 0x4b, 0x03, 0x04])) {
      return {
        ok: false,
        code: "MAGIC_MISMATCH_OOXML",
        reason: `Header berkas bukan kontainer ${claimedFormat.toUpperCase()} (OOXML) yang valid.`,
      };
    }
    return { ok: true };
  }

  if (claimedFormat === "image") {
    if (startsWithBytes(buf, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
      return { ok: true, detectedImageMime: "image/png" };
    }
    if (startsWithBytes(buf, [0xff, 0xd8, 0xff])) {
      return { ok: true, detectedImageMime: "image/jpeg" };
    }
    if (
      startsWithBytes(buf, [0x52, 0x49, 0x46, 0x46]) &&
      startsWithBytes(buf, [0x57, 0x45, 0x42, 0x50], 8)
    ) {
      return { ok: true, detectedImageMime: "image/webp" };
    }
    return {
      ok: false,
      code: "MAGIC_MISMATCH_IMAGE",
      reason: "Header gambar tidak valid (hanya mendukung PNG, JPEG, atau WEBP asli).",
    };
  }

  // Plain-text / structured data formats: txt, md, csv, tsv, json
  if (buf.includes(0x00)) {
    return {
      ok: false,
      code: "BINARY_IN_TEXT_FILE",
      reason: "Berkas teks mengandung byte biner (NUL) yang mencurigakan.",
    };
  }

  try {
    new TextDecoder("utf-8", { fatal: true }).decode(buf);
  } catch {
    return {
      ok: false,
      code: "INVALID_UTF8_TEXT",
      reason: "Berkas teks bukan UTF-8 yang valid.",
    };
  }

  const head = buf.subarray(0, Math.min(buf.length, 512)).toString("utf8");
  if (/<script[\s>]/i.test(head)) {
    return {
      ok: false,
      code: "SCRIPT_TAG_IN_TEXT",
      reason: "Berkas teks mengandung tag <script> aktif dan ditolak.",
    };
  }

  return { ok: true };
}
