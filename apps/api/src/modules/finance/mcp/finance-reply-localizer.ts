import type { SupportedBookingLang } from "../../chat/pipeline/booking-language.registry";
import {
  localizeBookingReplyText,
  resolveBookingLocalizationPlan,
  type BookingLocalizationPlan,
} from "../../chat/pipeline/booking-reply-formatter.util";
import {
  renderFinanceMarkdownTemplate,
  type FinanceTemplateSection,
} from "./finance-template.loader";

// Urutkan petunjuk unik per bahasa Latin agar tidak saling menimpa (mis. pt "despesa/hoje" vs es "por favor")
const FINANCE_LATIN_HINTS: Array<{ code: SupportedBookingLang; re: RegExp }> = [
  { code: "pt", re: /\b(?:despesa|receita|lan[cç]amento|estornar|hoje|dinheiro|exportar|or[cç]amento|recibo)\b/i },
  { code: "es", re: /\b(?:transacci[oó]n|gasto|ingreso|recibo|anular|ma[ñn]ana|exportar|cotizaci[oó]n|presupuesto)\b/i },
  { code: "fr", re: /\b(?:enregistrer|d[eé]pense|recette|facture|modifier|annuler|paiement|re[cç]u|exporter|devis)\b/i },
  { code: "de", re: /\b(?:erfassen|ausgabe|einnahme|beleg|quittung|stornieren|bearbeiten|rechnung|zahlung|exportieren|angebot)\b/i },
  { code: "id", re: /\b(?:catat|transaksi|struk|nota|kwitansi|kuitansi|faktur|penawaran|dokumen|ekspor|pajak|spt|pengeluaran|pemasukan|ubah|hapus|lunas|utang|piutang|laporan|aset|beli|bayar|jual|modal|rekening|masukin|tambahkan|juta|ribu|rupiah|saldo|penyusutan|setoran|cicil)\b/i },
  { code: "en", re: /\b(?:record|transaction|expense|income|receipt|update|delete|void|payable|receivable|report|asset|settle|export|invoice|quotation|tax|download)\b/i },
];

/**
 * Menentukan bahasa fast-path (12 bahasa) & rencana lokalisasi hybrid untuk balasan pembukuan
 * memakai mekanisme `resolveBookingLocalizationPlan` milik Google Calendar + kata kunci keuangan.
 */
export function resolveFinanceLocalization(params: {
  responseLanguage?: string;
  userMessage?: string;
  fallbackLang?: SupportedBookingLang;
}): BookingLocalizationPlan {
  const raw = (params.responseLanguage || "").trim().toLowerCase();
  const isAuto = !raw || raw === "auto";
  const hasMessage = Boolean(params.userMessage && params.userMessage.trim());

  if (isAuto && !hasMessage && params.fallbackLang) {
    return { mode: "fast_path", fastLang: params.fallbackLang, targetDirective: "auto" };
  }

  const plan = resolveBookingLocalizationPlan({
    responseLanguage: params.responseLanguage,
    userMessage: params.userMessage,
  });

  if (isAuto && hasMessage && params.userMessage) {
    for (const hint of FINANCE_LATIN_HINTS) {
      if (hint.re.test(params.userMessage)) {
        return { mode: "fast_path", fastLang: hint.code, targetDirective: "auto" };
      }
    }
  }

  if (isAuto && params.fallbackLang && plan.fastLang === "id" && hasMessage) {
    const clean = params.userMessage!.trim();
    const isExplicitIndo = /\b(?:ya|iya|batal|tidak|saya|tolong|mohon)\b/i.test(clean);
    if (!isExplicitIndo) {
      return { ...plan, fastLang: params.fallbackLang };
    }
  }

  return plan;
}

/**
 * Merender template Markdown 12 bahasa dan memanggil LLM Translator fallback bila diperlukan
 * (mis. dialek/bahasa di luar 12 bahasa fast-path).
 */
export async function renderLocalizedFinanceReply(params: {
  section: FinanceTemplateSection;
  vars?: Record<string, string>;
  responseLanguage?: string;
  userMessage?: string;
  fallbackLang?: SupportedBookingLang;
  translatorFn?: Parameters<typeof localizeBookingReplyText>[0]["translatorFn"];
}): Promise<{ lang: SupportedBookingLang; text: string }> {
  const plan = resolveFinanceLocalization({
    responseLanguage: params.responseLanguage,
    userMessage: params.userMessage,
    fallbackLang: params.fallbackLang,
  });

  const baseReply = renderFinanceMarkdownTemplate(plan.fastLang, params.section, params.vars);
  if (plan.mode === "fast_path") {
    return { lang: plan.fastLang, text: baseReply };
  }

  const translated = await localizeBookingReplyText({
    baseReply,
    fastLang: plan.fastLang,
    responseLanguage: params.responseLanguage,
    userMessage: params.userMessage,
    translatorFn: params.translatorFn,
  });
  return { lang: plan.fastLang, text: translated };
}
