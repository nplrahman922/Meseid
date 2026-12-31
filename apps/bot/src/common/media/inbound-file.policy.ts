export const BOT_MAX_INBOUND_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

const ALLOWED_DOCUMENT_EXTS = new Set([
  'pdf',
  'docx',
  'xlsx',
  'pptx',
  'csv',
  'tsv',
  'txt',
  'md',
  'json',
]);

const ALLOWED_IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp']);
const ALLOWED_AUDIO_EXTS = new Set(['ogg', 'mp3', 'm4a', 'wav']);

const HARD_BLOCKED_EXTS = new Set([
  'exe', 'msi', 'com', 'scr', 'bat', 'cmd', 'apk', 'aab', 'ipa',
  'dmg', 'pkg', 'app', 'deb', 'rpm', 'dll', 'so', 'dylib', 'elf',
  'bin', 'sys', 'reg', 'lnk', 'iso', 'img', 'pif', 'gadget',
  'js', 'mjs', 'cjs', 'ts', 'jsx', 'tsx', 'sh', 'bash', 'zsh',
  'ps1', 'psm1', 'psd1', 'vbs', 'vbe', 'wsf', 'wsh', 'hta',
  'py', 'pyc', 'pyw', 'php', 'phtml', 'phar', 'rb', 'pl', 'lua',
  'jar', 'class', 'war', 'ear', 'go', 'rs', 'c', 'cpp', 'cs', 'sql',
  'html', 'htm', 'xhtml', 'svg', 'svgz', 'xml', 'xsl', 'xslt',
  'swf', 'mhtml', 'mht', 'asp', 'aspx', 'jsp',
  'docm', 'xlsm', 'pptm', 'dotm', 'xltm', 'xlsb', 'doc', 'xls', 'ppt', 'rtf',
  'zip', 'rar', '7z', 'tar', 'gz', 'tgz', 'bz2', 'xz', 'cab',
]);

const BLOCKED_MIME_PATTERNS: RegExp[] = [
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

export type PreDownloadAction = 'document' | 'image_document' | 'audio_document' | 'block';

export interface PreDownloadGateResult {
  action: PreDownloadAction;
  safeFileName: string;
  code?: string;
  reason?: string;
  userReply?: string;
  isSecurityBlock?: boolean;
}

function classifyByMime(mimeType?: string): PreDownloadAction | null {
  const m = (mimeType || '').toLowerCase().split(';')[0]?.trim() || '';
  if (!m) return null;
  if (m === 'image/png' || m === 'image/jpeg' || m === 'image/jpg' || m === 'image/webp') {
    return 'image_document';
  }
  if (
    m === 'audio/ogg' ||
    m === 'audio/mpeg' ||
    m === 'audio/mp4' ||
    m === 'audio/x-m4a' ||
    m === 'audio/wav'
  ) {
    return 'audio_document';
  }
  if (
    m === 'application/pdf' ||
    m === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    m === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
    m === 'application/vnd.openxmlformats-officedocument.presentationml.presentation' ||
    m === 'text/csv' ||
    m === 'application/csv' ||
    m === 'text/tab-separated-values' ||
    m === 'text/plain' ||
    m === 'text/markdown' ||
    m === 'text/x-markdown' ||
    m === 'application/json' ||
    m === 'text/json'
  ) {
    return 'document';
  }
  return null;
}

/**
 * Lapis 1 (Bot Gateway): Memblokir file berbahaya / ukuran > 10 MB SEBELUM mengunduh bytes ke RAM.
 */
export function evaluateInboundDocumentPreDownload(params: {
  fileName?: string;
  mimeType?: string;
  fileSizeBytes?: number | null;
}): PreDownloadGateResult {
  const rawName = (params.fileName || '').trim();
  const normalizedMime = (params.mimeType || '').trim().toLowerCase();

  if (rawName.includes('\0') || BIDI_SPOOF_REGEX.test(rawName) || /(^|[\\/])\.\.([\\/]|$)/.test(rawName)) {
    return {
      action: 'block',
      safeFileName: 'lampiran-diblokir',
      code: 'SPOOFED_FILENAME',
      reason: 'Nama berkas mengandung karakter terlarang / spoofing.',
      isSecurityBlock: true,
      userReply:
        'Mohon maaf, berkas tersebut ditolak oleh sistem keamanan karena nama berkas mengandung karakter tidak aman.',
    };
  }

  const baseName = rawName.split(/[\\/]/).pop() || 'lampiran';
  const safeFileName = baseName.replace(/[\r\n\t]/g, ' ').slice(0, 180) || 'lampiran';

  for (const pat of BLOCKED_MIME_PATTERNS) {
    if (pat.test(normalizedMime)) {
      return {
        action: 'block',
        safeFileName,
        code: 'BLOCKED_MIME',
        reason: `MIME '${normalizedMime}' diblokir.`,
        isSecurityBlock: true,
        userReply: `Berkas '${safeFileName}' ditolak oleh sistem keamanan Meseid karena format skrip, executable, SVG/HTML aktif, macro, atau arsip terkompresi tidak diizinkan.`,
      };
    }
  }

  const parts = safeFileName.toLowerCase().split('.').filter(Boolean);
  const ext = parts.length >= 2 ? parts[parts.length - 1]! : null;

  if (ext && HARD_BLOCKED_EXTS.has(ext)) {
    return {
      action: 'block',
      safeFileName,
      code: 'BLOCKED_EXTENSION',
      reason: `Ekstensi .${ext} diblokir.`,
      isSecurityBlock: true,
      userReply: `Berkas '${safeFileName}' ditolak oleh sistem keamanan Meseid karena format '.${ext}' (skrip, executable, macro, atau arsip) tidak diizinkan.`,
    };
  }

  if (parts.length >= 3) {
    const prevExt = parts[parts.length - 2]!;
    if (HARD_BLOCKED_EXTS.has(prevExt)) {
      return {
        action: 'block',
        safeFileName,
        code: 'DOUBLE_EXTENSION_SPOOF',
        reason: `Ekstensi ganda .${prevExt}.${ext} diblokir.`,
        isSecurityBlock: true,
        userReply: `Berkas '${safeFileName}' ditolak oleh sistem keamanan karena menggunakan pola ekstensi ganda yang berisiko.`,
      };
    }
  }

  let resolvedAction: PreDownloadAction | null = null;
  if (ext) {
    if (ALLOWED_DOCUMENT_EXTS.has(ext)) resolvedAction = 'document';
    else if (ALLOWED_IMAGE_EXTS.has(ext)) resolvedAction = 'image_document';
    else if (ALLOWED_AUDIO_EXTS.has(ext)) resolvedAction = 'audio_document';
    else {
      return {
        action: 'block',
        safeFileName,
        code: 'UNSUPPORTED_EXTENSION',
        reason: `Ekstensi .${ext} belum didukung.`,
        isSecurityBlock: false,
        userReply: `Format berkas '.${ext}' belum didukung. Format aman yang didukung: PDF, DOCX, XLSX, PPTX, CSV, TXT, MD, JSON, serta gambar PNG/JPG/WEBP.`,
      };
    }
  } else {
    resolvedAction = classifyByMime(normalizedMime);
  }

  if (!resolvedAction) {
    return {
      action: 'block',
      safeFileName,
      code: 'UNKNOWN_FORMAT',
      reason: 'Format berkas tidak dikenali.',
      isSecurityBlock: false,
      userReply: `Format berkas '${safeFileName}' belum didukung. Kirim berkas dalam format PDF, DOCX, XLSX, PPTX, CSV, TXT, MD, JSON, atau gambar PNG/JPG/WEBP.`,
    };
  }

  if (
    typeof params.fileSizeBytes === 'number' &&
    Number.isFinite(params.fileSizeBytes) &&
    params.fileSizeBytes > BOT_MAX_INBOUND_FILE_BYTES
  ) {
    return {
      action: 'block',
      safeFileName,
      code: 'FILE_TOO_LARGE',
      reason: `Ukuran berkas ${params.fileSizeBytes} byte melebihi 10 MB.`,
      isSecurityBlock: false,
      userReply: `Ukuran berkas '${safeFileName}' terlalu besar (maksimal 10 MB). Silakan kirim berkas yang lebih ringkas ya.`,
    };
  }

  return {
    action: resolvedAction,
    safeFileName,
  };
}
