import { readFileSync } from "fs";
import { join } from "path";
import type { SupportedBookingLang } from "../../chat/pipeline/booking-language.registry";

export type FinanceTemplateSection =
  | "confirm_record"
  | "confirm_settle"
  | "confirm_update"
  | "confirm_delete"
  | "confirm_export"
  | "confirm_doc_action"
  | "confirm_tax_ntpn"
  | "ocr_mismatch"
  | "ocr_low_conf"
  | "pending_cancelled"
  | "pending_record_success"
  | "pending_settle_success"
  | "pending_update_success"
  | "pending_delete_success"
  | "pending_export_success"
  | "pending_doc_success"
  | "pending_tax_ntpn_success"
  | "disambiguation_list"
  | "kind_cash"
  | "kind_credit"
  | "kind_asset"
  | "gate_admin"
  | "gate_not_owner"
  | "gate_pro_required";

const FINANCE_TEMPLATES_DIR = join(
  __dirname,
  "../../../adapters/ai/prompts/finance-templates"
);
const parsedTemplateCache = new Map<string, Partial<Record<FinanceTemplateSection, string>>>();

function parseTemplateSections(markdown: string): Partial<Record<FinanceTemplateSection, string>> {
  const sections: Partial<Record<FinanceTemplateSection, string>> = {};
  const blocks = markdown.split(/^##\s+/m).filter(Boolean);

  for (const block of blocks) {
    const firstNewline = block.indexOf("\n");
    if (firstNewline === -1) continue;
    const key = block.slice(0, firstNewline).trim() as FinanceTemplateSection;
    const body = block.slice(firstNewline + 1).trim();
    if (key && body) {
      sections[key] = body;
    }
  }

  return sections;
}

function loadLanguageTemplates(
  lang: SupportedBookingLang
): Partial<Record<FinanceTemplateSection, string>> {
  const cached = parsedTemplateCache.get(lang);
  if (cached) return cached;

  try {
    const content = readFileSync(join(FINANCE_TEMPLATES_DIR, `${lang}.md`), "utf-8");
    const parsed = parseTemplateSections(content);
    parsedTemplateCache.set(lang, parsed);
    return parsed;
  } catch {
    return {};
  }
}

export function clearFinanceTemplateCache(): void {
  parsedTemplateCache.clear();
}

/**
 * Merender berkas template Markdown pembukuan sesuai salah satu dari 12 bahasa bawaan
 * dan mengganti placeholder variabel `{{...}}` (identik dengan booking-template.loader.ts).
 */
export function renderFinanceMarkdownTemplate(
  lang: SupportedBookingLang,
  section: FinanceTemplateSection,
  vars: Record<string, string> = {}
): string {
  const sections = loadLanguageTemplates(lang);
  const fallbackSections = lang === "id" ? sections : loadLanguageTemplates("id");
  let template = sections[section] || fallbackSections[section] || "";

  for (const [key, val] of Object.entries(vars)) {
    template = template.replace(new RegExp(`{{${key}}}`, "g"), val);
  }
  return template.trim();
}
