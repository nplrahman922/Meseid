import {
  BOOKING_LANGUAGE_REGISTRY,
  type SupportedBookingLang,
} from "./booking-language.registry";

const CUSTOM_STYLE_OR_DIALECT_RE =
  /\b(?:jaksel|gaul|santai|slang|krama|ngoko|alus|jawa|sunda|bali|minang|batak|betawi|campur|dialek|gaya|logat|keigo|casual|formal)\b/i;

export interface BookingLocalizationPlan {
  mode: "fast_path" | "llm_translate";
  fastLang: SupportedBookingLang;
  targetDirective: string;
}

export function detectFastPathMessageLang(text: string): SupportedBookingLang | null {
  if (!text || !text.trim() || !/\p{L}/u.test(text)) return "id";

  for (const entry of BOOKING_LANGUAGE_REGISTRY) {
    if (entry.scriptPattern && entry.scriptPattern.test(text)) {
      return entry.code;
    }
  }

  const matchedLatin: SupportedBookingLang[] = [];
  for (const entry of BOOKING_LANGUAGE_REGISTRY) {
    if (entry.keywordPattern && entry.keywordPattern.test(text)) {
      matchedLatin.push(entry.code);
    }
  }

  if (matchedLatin.length === 1) return matchedLatin[0]!;
  if (matchedLatin.includes("id")) return "id";
  if (matchedLatin.includes("en")) return "en";
  return null;
}

export function parseAllowedFastPathLangs(raw: string): SupportedBookingLang[] {
  const matches: Array<{ code: SupportedBookingLang; index: number }> = [];
  for (const entry of BOOKING_LANGUAGE_REGISTRY) {
    const m = entry.settingPattern.exec(raw);
    if (m) {
      matches.push({ code: entry.code, index: m.index });
    }
  }
  matches.sort((a, b) => a.index - b.index);
  return matches.map((m) => m.code);
}

/**
 * Menentukan apakah balasan booking bisa memakai fast-path Markdown bawaan (0 ms)
 * atau perlu diterjemahkan dinamis oleh LLM Translator.
 */
export function resolveBookingLocalizationPlan(params: {
  responseLanguage?: string;
  userMessage?: string;
  aiReply?: string;
}): BookingLocalizationPlan {
  const raw = (params.responseLanguage || "").trim();
  const sampleText = `${params.userMessage || ""} ${params.aiReply || ""}`.trim();
  const detected = detectFastPathMessageLang(sampleText);

  if (!raw || raw.toLowerCase() === "auto") {
    if (detected) {
      return { mode: "fast_path", fastLang: detected, targetDirective: "auto" };
    }
    return { mode: "llm_translate", fastLang: "id", targetDirective: "auto" };
  }

  const allowed = parseAllowedFastPathLangs(raw);
  const hasCustomStyle = CUSTOM_STYLE_OR_DIALECT_RE.test(raw);

  if (hasCustomStyle || allowed.length === 0) {
    const fastFallback =
      allowed.length > 0 ? (detected && allowed.includes(detected) ? detected : allowed[0]!) : "id";
    return {
      mode: "llm_translate",
      fastLang: fastFallback,
      targetDirective: raw,
    };
  }

  const fastLang = detected && allowed.includes(detected) ? detected : allowed[0]!;
  return {
    mode: "fast_path",
    fastLang,
    targetDirective: raw,
  };
}

/**
 * Helper sinkron untuk memilih kode bahasa fast-path terdekat (tetap kompatibel dengan seluruh test lama).
 */
export function resolveTargetBookingLanguage(params: {
  responseLanguage?: string;
  userMessage?: string;
  aiReply?: string;
}): SupportedBookingLang {
  return resolveBookingLocalizationPlan(params).fastLang;
}
