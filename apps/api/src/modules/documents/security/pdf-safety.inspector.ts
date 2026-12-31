export interface PdfSafetyResult {
  ok: boolean;
  code?: string;
  reason?: string;
}

const PDF_ACTIVE_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\/JavaScript(?![A-Za-z0-9])/i, label: "/JavaScript" },
  { pattern: /\/JS(?=\s*[\(<\/\[])/i, label: "/JS" },
  { pattern: /\/Launch(?![A-Za-z0-9])/i, label: "/Launch" },
  { pattern: /\/RichMedia(?![A-Za-z0-9])/i, label: "/RichMedia" },
  { pattern: /\/XFA(?![A-Za-z0-9])/i, label: "/XFA" },
  { pattern: /\/SubmitForm(?![A-Za-z0-9])/i, label: "/SubmitForm" },
  { pattern: /\/ImportData(?![A-Za-z0-9])/i, label: "/ImportData" },
];

/**
 * Lapis 3 (PDF): Memblokir PDF yang menyisipkan skrip/aksi aktif berbahaya
 * sebelum diserahkan ke parser teks deterministik.
 */
export function inspectPdfActiveContent(buf: Buffer): PdfSafetyResult {
  const raw = buf.toString("latin1");

  for (const item of PDF_ACTIVE_PATTERNS) {
    if (item.pattern.test(raw)) {
      return {
        ok: false,
        code: "PDF_ACTIVE_SCRIPT_BLOCKED",
        reason: `Berkas PDF mengandung aksi/skrip aktif terlarang (${item.label}) dan diblokir demi keamanan.`,
      };
    }
  }

  return { ok: true };
}
