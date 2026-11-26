import { normalizeOwnerTimezone } from "./schedule-timezone.util";
import {
  BOOKING_LANGUAGE_MAP,
  type SupportedBookingLang,
} from "./booking-language.registry";
import {
  hasBookingTemplateSection,
  renderBookingMarkdownTemplate,
  type BookingTemplateSection,
} from "./booking-template.loader";
import {
  resolveBookingLocalizationPlan,
  resolveTargetBookingLanguage,
} from "./booking-language.resolver";
import { translateBookingReplyAction } from "./booking-reply-translator.action";

export type { SupportedBookingLang } from "./booking-language.registry";
export {
  resolveBookingLocalizationPlan,
  resolveTargetBookingLanguage,
} from "./booking-language.resolver";

function extractFactDigits(isoDates: string[], timeZone: string): string[] {
  const tz = normalizeOwnerTimezone(timeZone);
  const tokens = new Set<string>();
  for (const iso of isoDates) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) continue;
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: tz,
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      hour12: false,
    }).formatToParts(d);
    for (const p of parts) {
      if (p.type === "day" || p.type === "year" || p.type === "hour") {
        tokens.add(p.value);
      }
    }
  }
  return Array.from(tokens);
}

export function formatLocalizedDateRange(
  startIso: string,
  endIso: string,
  timeZone: string,
  lang: SupportedBookingLang
): string {
  const tz = normalizeOwnerTimezone(timeZone);
  const entry = BOOKING_LANGUAGE_MAP.get(lang) || BOOKING_LANGUAGE_MAP.get("id")!;
  const start = new Date(startIso);
  const end = new Date(endIso);
  const datePart = new Intl.DateTimeFormat(entry.locale, {
    timeZone: tz,
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(start);
  const startTime = new Intl.DateTimeFormat(entry.locale, {
    timeZone: tz,
    hour: "2-digit",
    minute: "2-digit",
    hour12: entry.hour12,
  }).format(start);
  const endTime = new Intl.DateTimeFormat(entry.locale, {
    timeZone: tz,
    hour: "2-digit",
    minute: "2-digit",
    hour12: entry.hour12,
  }).format(end);

  return `${datePart}, ${startTime}–${endTime} (${tz})`;
}

export function formatBookingPendingReply(params: {
  lang: SupportedBookingLang;
  customerName: string;
  serviceName: string;
  startAt: string;
  endAt: string;
  timeZone: string;
}): string {
  const timeRange = formatLocalizedDateRange(
    params.startAt,
    params.endAt,
    params.timeZone,
    params.lang
  );
  return renderBookingMarkdownTemplate(params.lang, "pending", {
    customerName: params.customerName,
    serviceName: params.serviceName,
    timeRange,
  });
}

export function formatBookingConflictReply(params: {
  lang: SupportedBookingLang;
  slots: Array<{ startAt: string; endAt: string; label: string }>;
  timeZone: string;
}): string {
  if (params.slots.length === 0) {
    return renderBookingMarkdownTemplate(params.lang, "conflict_empty");
  }
  const slotLabels = params.slots.map((s) =>
    params.lang === "id"
      ? s.label
      : formatLocalizedDateRange(s.startAt, s.endAt, params.timeZone, params.lang)
  );
  return renderBookingMarkdownTemplate(params.lang, "conflict", {
    slotList: slotLabels.map((l) => `• ${l}`).join("\n"),
  });
}

export function formatBookingDraftConfirmReply(params: {
  lang: SupportedBookingLang;
  customerName: string;
  serviceName: string;
  startAt: string;
  endAt: string;
  timeZone: string;
}): string {
  const timeRange = formatLocalizedDateRange(
    params.startAt,
    params.endAt,
    params.timeZone,
    params.lang
  );
  return renderBookingMarkdownTemplate(params.lang, "draft_confirm", {
    customerName: params.customerName,
    serviceName: params.serviceName,
    timeRange,
  });
}

export function formatBookingDraftCancelledReply(params: {
  lang: SupportedBookingLang;
  customerName: string;
}): string {
  return renderBookingMarkdownTemplate(params.lang, "draft_cancelled", {
    customerName: params.customerName,
  });
}

export function formatBookingGuardReply(
  lang: SupportedBookingLang,
  bookingEnabled: boolean
): string {
  return renderBookingMarkdownTemplate(
    lang,
    bookingEnabled ? "guard_incomplete" : "guard_disabled"
  );
}

/**
 * Membangun balasan booking secara adaptif:
 * - Fast-path Markdown (0 ms, $0) untuk 12 bahasa bawaan (id, en, zh, es, ar, hi, pt, ru, ja, fr, de, ko).
 * - LLM Translator + validasi fakta untuk bahasa/gaya lain di luar fast-path (fallback aman ke fast-path).
 */
export async function localizeBookingReplyText(params: {
  baseReply: string;
  fastLang: SupportedBookingLang;
  requiredSection?: BookingTemplateSection;
  responseLanguage?: string;
  userMessage?: string;
  aiReply?: string;
  modelId?: string;
  factIsoDates?: string[];
  timeZone?: string;
  translatorFn?: typeof translateBookingReplyAction;
}): Promise<string> {
  const plan = resolveBookingLocalizationPlan({
    responseLanguage: params.responseLanguage,
    userMessage: params.userMessage,
    aiReply: params.aiReply,
  });
  const missingOptionalSection =
    plan.mode === "fast_path" &&
    Boolean(params.requiredSection) &&
    !hasBookingTemplateSection(plan.fastLang, params.requiredSection!);

  if (plan.mode === "fast_path" && !missingOptionalSection) {
    return params.baseReply;
  }

  const doTranslate = params.translatorFn || translateBookingReplyAction;
  const requiredNumericTokens = params.factIsoDates?.length
    ? extractFactDigits(params.factIsoDates, params.timeZone || "Asia/Jakarta").filter((t) =>
        params.baseReply.includes(t)
      )
    : [];
  const targetDirective = missingOptionalSection
    ? BOOKING_LANGUAGE_MAP.get(plan.fastLang)?.locale || plan.fastLang || plan.targetDirective
    : plan.targetDirective;

  return await doTranslate({
    baseReply: params.baseReply,
    targetDirective,
    userMessage: params.userMessage,
    modelId: params.modelId,
    requiredNumericTokens,
  });
}
