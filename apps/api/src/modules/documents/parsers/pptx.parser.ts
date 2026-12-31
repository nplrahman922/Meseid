import { FILE_SECURITY_LIMITS } from "../security/file-security.policy";
import {
  extractSafeZipEntriesText,
  type ZipEntryMeta,
} from "../security/ooxml-container.inspector";

export interface PptxParseResult {
  ok: boolean;
  extractedText: string;
  slideCount: number;
  warning?: string;
}

function decodeXmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number(num);
      return Number.isFinite(code) && code >= 32 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : " ";
    });
}

function extractSlideNumber(entryName: string): number {
  const match = entryName.match(/slide(\d+)\.xml$/i);
  return match ? Number(match[1]) : Number.MAX_SAFE_INTEGER;
}

function extractTextFromSlideXml(xml: string): string {
  const paragraphs: string[] = [];
  const pMatches = xml.match(/<a:p\b[^>]*>[\s\S]*?<\/a:p>/gi) || [xml];

  for (const pBlock of pMatches) {
    const runs: string[] = [];
    const textRegex = /<a:t\b[^>]*>([\s\S]*?)<\/a:t>/gi;
    let m: RegExpExecArray | null;
    while ((m = textRegex.exec(pBlock)) !== null) {
      const chunk = decodeXmlEntities(m[1] || "").trim();
      if (chunk) runs.push(chunk);
    }
    if (runs.length > 0) {
      paragraphs.push(runs.join(" "));
    }
  }

  return paragraphs.join("\n").trim();
}

/**
 * Mengekstrak teks slide PPTX secara read-only murni dari ppt/slides/slide*.xml
 * menggunakan entri ZIP yang sudah lolos inspeksi anti-macro & anti-zip-bomb.
 */
export function parsePptxDeterministic(
  buffer: Buffer,
  entries: ZipEntryMeta[]
): PptxParseResult {
  const slideEntries = entries
    .filter((e) => /^ppt\/slides\/slide\d+\.xml$/i.test(e.name.replace(/\\/g, "/")))
    .sort((a, b) => extractSlideNumber(a.name) - extractSlideNumber(b.name));

  if (slideEntries.length === 0) {
    return {
      ok: false,
      extractedText: "",
      slideCount: 0,
      warning: "Presentasi PPTX tidak memiliki slide teks yang terbaca.",
    };
  }

  const boundedSlides = slideEntries.slice(0, FILE_SECURITY_LIMITS.maxPptxSlides);
  const extractedXml = extractSafeZipEntriesText(buffer, boundedSlides, () => true);

  const parts: string[] = [];
  for (let i = 0; i < extractedXml.length; i++) {
    const slideText = extractTextFromSlideXml(extractedXml[i]!.text);
    if (slideText) {
      parts.push(`[Slide ${i + 1}]\n${slideText}`);
    }
  }

  const truncatedNote =
    slideEntries.length > FILE_SECURITY_LIMITS.maxPptxSlides
      ? `\n\n[Catatan: Ditampilkan ${FILE_SECURITY_LIMITS.maxPptxSlides} dari total ${slideEntries.length} slide.]`
      : "";

  return {
    ok: parts.length > 0,
    extractedText: parts.length > 0 ? `${parts.join("\n\n")}${truncatedNote}` : "",
    slideCount: slideEntries.length,
  };
}
