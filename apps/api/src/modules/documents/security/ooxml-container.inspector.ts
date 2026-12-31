import { inflateRawSync } from "node:zlib";
import { FILE_SECURITY_LIMITS } from "./file-security.policy";

export type OoxmlFormat = "docx" | "xlsx" | "pptx";

export interface ZipEntryMeta {
  name: string;
  compressionMethod: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
}

export interface OoxmlInspectionResult {
  ok: boolean;
  code?: string;
  reason?: string;
  entries?: ZipEntryMeta[];
}

const REQUIRED_ANCHOR_BY_FORMAT: Record<OoxmlFormat, string> = {
  docx: "word/document.xml",
  xlsx: "xl/workbook.xml",
  pptx: "ppt/presentation.xml",
};

const DANGEROUS_ENTRY_PATTERNS: RegExp[] = [
  /vbaproject\.bin$/i,
  /(^|\/)vba\//i,
  /(^|\/)activex\//i,
  /\.(exe|dll|bat|cmd|sh|ps1|js|mjs|vbs|vbe|hta|scr|msi|jar|py|php|html|htm|svg)$/i,
];

function findEocdOffset(buf: Buffer): number {
  const minOffset = Math.max(0, buf.length - 65557);
  for (let i = buf.length - 22; i >= minOffset; i--) {
    if (
      buf[i] === 0x50 &&
      buf[i + 1] === 0x4b &&
      buf[i + 2] === 0x05 &&
      buf[i + 3] === 0x06
    ) {
      return i;
    }
  }
  return -1;
}

/**
 * Membaca Central Directory ZIP secara murni tanpa dekompresi untuk inspeksi keamanan.
 */
export function readZipCentralDirectory(buf: Buffer): ZipEntryMeta[] | null {
  const eocdOffset = findEocdOffset(buf);
  if (eocdOffset < 0 || eocdOffset + 22 > buf.length) return null;

  const totalEntries = buf.readUInt16LE(eocdOffset + 10);
  const cdSize = buf.readUInt32LE(eocdOffset + 12);
  const cdOffset = buf.readUInt32LE(eocdOffset + 16);

  if (cdOffset + cdSize > buf.length) return null;
  if (totalEntries > FILE_SECURITY_LIMITS.maxZipEntries + 50) {
    // Tetap tangkap sebagai pelanggaran batas entri
    return Array.from({ length: FILE_SECURITY_LIMITS.maxZipEntries + 1 }, () => ({
      name: "__overflow__",
      compressionMethod: 0,
      compressedSize: 0,
      uncompressedSize: 0,
      localHeaderOffset: 0,
    }));
  }

  const entries: ZipEntryMeta[] = [];
  let cursor = cdOffset;
  const cdEnd = cdOffset + cdSize;

  while (cursor + 46 <= cdEnd && entries.length < totalEntries) {
    if (buf.readUInt32LE(cursor) !== 0x02014b50) return null;
    const compressionMethod = buf.readUInt16LE(cursor + 10);
    const compressedSize = buf.readUInt32LE(cursor + 20);
    const uncompressedSize = buf.readUInt32LE(cursor + 24);
    const nameLen = buf.readUInt16LE(cursor + 28);
    const extraLen = buf.readUInt16LE(cursor + 30);
    const commentLen = buf.readUInt16LE(cursor + 32);
    const localHeaderOffset = buf.readUInt32LE(cursor + 42);

    const nameStart = cursor + 46;
    const nameEnd = nameStart + nameLen;
    if (nameEnd > cdEnd) return null;

    const name = buf.subarray(nameStart, nameEnd).toString("utf8");
    entries.push({
      name,
      compressionMethod,
      compressedSize,
      uncompressedSize,
      localHeaderOffset,
    });
    cursor = nameEnd + extraLen + commentLen;
  }

  return entries;
}

/**
 * Lapis 3 (OOXML): Tolak macro (vbaProject.bin), ActiveX, skrip tertanam, dan Zip Bomb.
 */
export function inspectOoxmlContainer(
  buf: Buffer,
  format: OoxmlFormat
): OoxmlInspectionResult {
  const entries = readZipCentralDirectory(buf);
  if (!entries || entries.length === 0) {
    return {
      ok: false,
      code: "CORRUPT_OOXML_ARCHIVE",
      reason: `Struktur arsip ${format.toUpperCase()} rusak atau tidak valid.`,
    };
  }

  if (entries.length > FILE_SECURITY_LIMITS.maxZipEntries) {
    return {
      ok: false,
      code: "ZIP_BOMB_TOO_MANY_ENTRIES",
      reason: `Berkas ${format.toUpperCase()} memiliki terlalu banyak entri internal (> ${FILE_SECURITY_LIMITS.maxZipEntries}).`,
    };
  }

  let totalUncompressed = 0;
  let hasRequiredAnchor = false;
  const requiredAnchor = REQUIRED_ANCHOR_BY_FORMAT[format];

  for (const entry of entries) {
    const normalized = entry.name.replace(/\\/g, "/");
    if (normalized.startsWith("/") || /(^|\/)\.\.(\/|$)/.test(normalized)) {
      return {
        ok: false,
        code: "ZIP_SLIP_ENTRY",
        reason: "Arsip dokumen mengandung path traversal (Zip Slip) dan ditolak.",
      };
    }

    for (const pat of DANGEROUS_ENTRY_PATTERNS) {
      if (pat.test(normalized)) {
        return {
          ok: false,
          code: "OOXML_MACRO_OR_SCRIPT_BLOCKED",
          reason: `Dokumen mengandung komponen aktif/macro terlarang (${normalized}).`,
        };
      }
    }

    totalUncompressed += entry.uncompressedSize;
    if (totalUncompressed > FILE_SECURITY_LIMITS.maxZipUncompressedBytes) {
      return {
        ok: false,
        code: "ZIP_BOMB_SIZE_EXCEEDED",
        reason: "Ukuran isi dokumen setelah ekstraksi melebihi batas aman 25 MB (indikasi Zip Bomb).",
      };
    }

    if (
      entry.uncompressedSize > 1024 * 1024 &&
      entry.compressedSize > 0 &&
      entry.uncompressedSize / entry.compressedSize > FILE_SECURITY_LIMITS.maxZipCompressionRatio
    ) {
      return {
        ok: false,
        code: "ZIP_BOMB_RATIO_EXCEEDED",
        reason: "Rasio kompresi dokumen tidak wajar (indikasi Zip Bomb) dan ditolak.",
      };
    }

    if (normalized.toLowerCase() === requiredAnchor) {
      hasRequiredAnchor = true;
    }
  }

  if (!hasRequiredAnchor) {
    return {
      ok: false,
      code: "INVALID_OOXML_STRUCTURE",
      reason: `Berkas tidak memiliki struktur internal ${format.toUpperCase()} yang sah (${requiredAnchor}).`,
    };
  }

  return { ok: true, entries };
}

/**
 * Membaca konten teks entri tertentu dari arsip OOXML yang sudah lolos inspeksi dengan batas byte ketat.
 */
export function extractSafeZipEntriesText(
  buf: Buffer,
  entries: ZipEntryMeta[],
  predicate: (name: string) => boolean,
  maxTotalBytes = 4 * 1024 * 1024
): Array<{ name: string; text: string }> {
  const results: Array<{ name: string; text: string }> = [];
  let totalRead = 0;

  for (const entry of entries) {
    if (!predicate(entry.name)) continue;
    const offset = entry.localHeaderOffset;
    if (offset + 30 > buf.length || buf.readUInt32LE(offset) !== 0x04034b50) continue;

    const nameLen = buf.readUInt16LE(offset + 26);
    const extraLen = buf.readUInt16LE(offset + 28);
    const dataStart = offset + 30 + nameLen + extraLen;
    const dataEnd = dataStart + entry.compressedSize;
    if (dataEnd > buf.length) continue;

    const rawSlice = buf.subarray(dataStart, dataEnd);
    let outBuf: Buffer;
    if (entry.compressionMethod === 0) {
      outBuf = rawSlice;
    } else if (entry.compressionMethod === 8) {
      outBuf = inflateRawSync(rawSlice, { maxOutputLength: Math.min(2 * 1024 * 1024, maxTotalBytes) });
    } else {
      continue;
    }

    totalRead += outBuf.length;
    if (totalRead > maxTotalBytes) break;
    results.push({ name: entry.name, text: outBuf.toString("utf8") });
  }

  return results;
}
