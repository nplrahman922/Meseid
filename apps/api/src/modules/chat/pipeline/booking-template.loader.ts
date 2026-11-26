import { readFileSync } from "fs";
import { join } from "path";
import type { SupportedBookingLang } from "./booking-language.registry";

export type BookingTemplateSection =
  | "pending"
  | "conflict"
  | "conflict_empty"
  | "guard_disabled"
  | "guard_incomplete"
  | "draft_confirm"
  | "draft_cancelled";

const BOOKING_TEMPLATES_DIR = join(
  __dirname,
  "../../../adapters/ai/prompts/booking-templates"
);
const parsedTemplateCache = new Map<string, Partial<Record<BookingTemplateSection, string>>>();

function parseTemplateSections(markdown: string): Partial<Record<BookingTemplateSection, string>> {
  const sections: Partial<Record<BookingTemplateSection, string>> = {};
  const blocks = markdown.split(/^##\s+/m).filter(Boolean);

  for (const block of blocks) {
    const firstNewline = block.indexOf("\n");
    if (firstNewline === -1) continue;
    const key = block.slice(0, firstNewline).trim() as BookingTemplateSection;
    const body = block.slice(firstNewline + 1).trim();
    if (key && body) {
      sections[key] = body;
    }
  }

  return sections;
}

function loadLanguageTemplates(
  lang: SupportedBookingLang
): Partial<Record<BookingTemplateSection, string>> {
  const cached = parsedTemplateCache.get(lang);
  if (cached) return cached;

  try {
    const content = readFileSync(join(BOOKING_TEMPLATES_DIR, `${lang}.md`), "utf-8");
    const parsed = parseTemplateSections(content);
    parsedTemplateCache.set(lang, parsed);
    return parsed;
  } catch {
    return {};
  }
}

export function clearBookingTemplateCache(): void {
  parsedTemplateCache.clear();
}

export function hasBookingTemplateSection(
  lang: SupportedBookingLang,
  section: BookingTemplateSection
): boolean {
  return Boolean(loadLanguageTemplates(lang)[section]);
}

/**
 * Merender berkas template Markdown booking sesuai bahasa bawaan dan mengganti placeholder variabel.
 */
export function renderBookingMarkdownTemplate(
  lang: SupportedBookingLang,
  section: BookingTemplateSection,
  vars: Record<string, string> = {}
): string {
  const sections = loadLanguageTemplates(lang);
  const enSections = lang === "en" ? sections : loadLanguageTemplates("en");
  const idSections = lang === "id" ? sections : loadLanguageTemplates("id");
  let template = sections[section] || enSections[section] || idSections[section] || "";

  for (const [key, val] of Object.entries(vars)) {
    template = template.replace(new RegExp(`{{${key}}}`, "g"), val);
  }
  return template.trim();
}
