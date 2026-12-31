export type SafeDocumentFormat =
  | "pdf"
  | "docx"
  | "xlsx"
  | "pptx"
  | "csv"
  | "tsv"
  | "txt"
  | "md"
  | "json"
  | "image";

export type InboundAccessMode = "assistant" | "admin_restricted";

export const FILE_SECURITY_LIMITS = {
  maxFileSizeBytesAssistant: 10 * 1024 * 1024, // 10 MB
  maxFileSizeBytesAdmin: 5 * 1024 * 1024, // 5 MB
  maxExtractedCharsAssistant: 12_000,
  maxExtractedCharsAdmin: 6_000,
  maxPdfPages: 30,
  maxXlsxSheets: 10,
  maxXlsxRowsPerSheet: 250,
  maxCsvRows: 500,
  maxCsvCols: 30,
  maxPptxSlides: 40,
  maxZipEntries: 500,
  maxZipUncompressedBytes: 25 * 1024 * 1024, // 25 MB
  maxZipCompressionRatio: 100,
  parserTimeoutMs: 10_000,
} as const;

export const ALLOWED_DOC_EXT_TO_FORMAT: Record<string, SafeDocumentFormat> = {
  pdf: "pdf",
  docx: "docx",
  xlsx: "xlsx",
  pptx: "pptx",
  csv: "csv",
  tsv: "tsv",
  txt: "txt",
  md: "md",
  json: "json",
  png: "image",
  jpg: "image",
  jpeg: "image",
  webp: "image",
};

export const ADMIN_RESTRICTED_ALLOWED_FORMATS = new Set<SafeDocumentFormat>([
  "pdf",
  "txt",
  "md",
  "csv",
]);

/**
 * Daftar keras ekstensi berbahaya: executable, skrip, web/SVG aktif, office ber-macro,
 * format legacy biner, serta arsip terkompresi.
 */
export const HARD_BLOCKED_EXTENSIONS = new Set<string>([
  // Executable & Installer
  "exe", "msi", "com", "scr", "bat", "cmd", "apk", "aab", "ipa",
  "dmg", "pkg", "app", "deb", "rpm", "dll", "so", "dylib", "elf",
  "bin", "sys", "reg", "lnk", "iso", "img", "pif", "gadget",
  // Skrip & Kode Aktif
  "js", "mjs", "cjs", "ts", "jsx", "tsx", "sh", "bash", "zsh",
  "ps1", "psm1", "psd1", "vbs", "vbe", "wsf", "wsh", "hta",
  "py", "pyc", "pyw", "php", "phtml", "phar", "rb", "pl", "lua",
  "jar", "class", "war", "ear", "go", "rs", "c", "cpp", "cs", "sql",
  // Markup Web & Vektor Aktif (XSS/XXE)
  "html", "htm", "xhtml", "svg", "svgz", "xml", "xsl", "xslt",
  "swf", "mhtml", "mht", "asp", "aspx", "jsp",
  // Office Ber-Macro & Legacy Biner
  "docm", "xlsm", "pptm", "dotm", "xltm", "xlsb", "doc", "xls", "ppt", "rtf",
  // Arsip Terkompresi (anti zip-bomb & penyelundupan)
  "zip", "rar", "7z", "tar", "gz", "tgz", "bz2", "xz", "cab",
]);

export const HARD_BLOCKED_MIME_PATTERNS: RegExp[] = [
  /svg/i,
  /text\/html/i,
  /application\/xhtml/i,
  /javascript/i,
  /ecmascript/i,
  /x-msdownload/i,
  /x-msdos-program/i,
  /x-executable/i,
  /x-sh/i,
  /x-shellscript/i,
  /x-php/i,
  /x-python/i,
  /x-bat/i,
  /x-dosexec/i,
  /macroenabled/i,
  /vnd\.android\.package-archive/i,
  /application\/(zip|x-zip-compressed|x-rar|x-7z-compressed|gzip|x-tar)/i,
  /application\/(xml|xhtml\+xml)|text\/xml/i,
];

const BIDI_SPOOF_REGEX = /[\u202A-\u202E\u2066-\u2069]/;

export interface FileNameInspectionResult {
  ok: boolean;
  safeFileName: string;
  extension: string | null;
  claimedFormat: SafeDocumentFormat | null;
  code?: string;
  reason?: string;
  isSecurityBlock?: boolean;
}

export function inferFormatFromMime(mimeType?: string): SafeDocumentFormat | null {
  const m = (mimeType || "").toLowerCase().split(";")[0]?.trim() || "";
  if (!m) return null;
  if (m === "application/pdf") return "pdf";
  if (m === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") return "docx";
  if (m === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet") return "xlsx";
  if (m === "application/vnd.openxmlformats-officedocument.presentationml.presentation") return "pptx";
  if (m === "text/csv" || m === "application/csv") return "csv";
  if (m === "text/tab-separated-values") return "tsv";
  if (m === "text/markdown" || m === "text/x-markdown") return "md";
  if (m === "text/plain") return "txt";
  if (m === "application/json" || m === "text/json") return "json";
  if (m === "image/png" || m === "image/jpeg" || m === "image/jpg" || m === "image/webp") return "image";
  return null;
}

/**
 * Lapis 1: Validasi nama berkas, MIME, ekstensi ganda, karakter RLO, dan daftar blokir keras.
 */
export function inspectFileNameAndMime(
  rawFileName?: string,
  mimeType?: string
): FileNameInspectionResult {
  const trimmedName = (rawFileName || "").trim();
  const normalizedMime = (mimeType || "").trim().toLowerCase();

  if (trimmedName.includes("\0")) {
    return {
      ok: false,
      safeFileName: "invalid",
      extension: null,
      claimedFormat: null,
      code: "FILENAME_NULL_BYTE",
      reason: "Nama berkas mengandung karakter null byte ilegal.",
      isSecurityBlock: true,
    };
  }

  if (BIDI_SPOOF_REGEX.test(trimmedName)) {
    return {
      ok: false,
      safeFileName: "invalid",
      extension: null,
      claimedFormat: null,
      code: "FILENAME_BIDI_SPOOF",
      reason: "Nama berkas mengandung karakter pembalik arah teks (RLO/BiDi spoofing).",
      isSecurityBlock: true,
    };
  }

  if (/(^|[\\/])\.\.([\\/]|$)/.test(trimmedName)) {
    return {
      ok: false,
      safeFileName: "invalid",
      extension: null,
      claimedFormat: null,
      code: "FILENAME_PATH_TRAVERSAL",
      reason: "Nama berkas mengandung pola path traversal terlarang.",
      isSecurityBlock: true,
    };
  }

  const baseName = trimmedName.split(/[\\/]/).pop() || "";
  const safeFileName = baseName.replace(/[\r\n\t]/g, " ").slice(0, 180) || "lampiran";

  for (const pat of HARD_BLOCKED_MIME_PATTERNS) {
    if (pat.test(normalizedMime)) {
      return {
        ok: false,
        safeFileName,
        extension: null,
        claimedFormat: null,
        code: "BLOCKED_MIME_TYPE",
        reason: `Tipe MIME '${normalizedMime}' termasuk format aktif/berisiko dan diblokir.`,
        isSecurityBlock: true,
      };
    }
  }

  const parts = safeFileName.toLowerCase().split(".").filter(Boolean);
  const ext = parts.length >= 2 ? parts[parts.length - 1]! : null;

  if (ext && HARD_BLOCKED_EXTENSIONS.has(ext)) {
    return {
      ok: false,
      safeFileName,
      extension: ext,
      claimedFormat: null,
      code: "BLOCKED_EXTENSION",
      reason: `Ekstensi '.${ext}' termasuk format skrip/executable/macro/arsip yang diblokir.`,
      isSecurityBlock: true,
    };
  }

  // Deteksi ekstensi ganda tersamar (misal: payload.exe.txt atau script.js.pdf)
  if (parts.length >= 3) {
    const prevExt = parts[parts.length - 2]!;
    if (HARD_BLOCKED_EXTENSIONS.has(prevExt)) {
      return {
        ok: false,
        safeFileName,
        extension: ext,
        claimedFormat: null,
        code: "DOUBLE_EXTENSION_SPOOF",
        reason: `Nama berkas memakai pola ekstensi ganda berbahaya (.${prevExt}.${ext}).`,
        isSecurityBlock: true,
      };
    }
  }

  const formatFromExt = ext ? ALLOWED_DOC_EXT_TO_FORMAT[ext] ?? null : null;
  const formatFromMime = inferFormatFromMime(normalizedMime);

  if (ext && !formatFromExt) {
    return {
      ok: false,
      safeFileName,
      extension: ext,
      claimedFormat: null,
      code: "UNSUPPORTED_EXTENSION",
      reason: `Format berkas '.${ext}' tidak termasuk dalam daftar format aman yang didukung.`,
      isSecurityBlock: false,
    };
  }

  const claimedFormat = formatFromExt || formatFromMime;
  if (!claimedFormat) {
    return {
      ok: false,
      safeFileName,
      extension: ext,
      claimedFormat: null,
      code: "UNKNOWN_FORMAT",
      reason: "Format berkas tidak dikenali atau tidak diizinkan.",
      isSecurityBlock: false,
    };
  }

  return {
    ok: true,
    safeFileName,
    extension: ext,
    claimedFormat,
  };
}
