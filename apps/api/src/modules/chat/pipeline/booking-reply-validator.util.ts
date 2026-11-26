import { AiCotCleaner } from "../../../adapters/ai/sanitizer/ai-cot-cleaner";

export interface ValidatedBookingReply {
  ok: boolean;
  reply: string;
  reason?: string;
}

export function normalizeLocalizedNumerals(text: string): string {
  return text
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u0966-\u096f]/g, (d) => String(d.charCodeAt(0) - 0x0966));
}

export function extractBookingTranslatorReply(
  raw: string,
  expectJson: boolean
): { reply: string; jsonValid: boolean } {
  const trimmed = (raw || "").trim();
  const candidates = [trimmed];
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) candidates.unshift(fenced[1].trim());
  const brace = trimmed.match(/\{[\s\S]*\}/);
  if (brace?.[0]) candidates.push(brace[0].trim());

  for (const cand of candidates) {
    try {
      const parsed = JSON.parse(cand);
      if (parsed && typeof parsed.reply === "string" && parsed.reply.trim()) {
        return { reply: parsed.reply.trim(), jsonValid: true };
      }
    } catch {}
  }

  if (expectJson) {
    return { reply: trimmed, jsonValid: false };
  }
  return {
    reply: AiCotCleaner.cleanThinkingArtifacts(trimmed).trim(),
    jsonValid: true,
  };
}

export function hasMetaOrCotLeak(text: string): boolean {
  return (
    AiCotCleaner.isEnglishMonologue(text) ||
    /<think>/i.test(text) ||
    /^- User message/i.test(text) ||
    /\bTemplate response\b/i.test(text) ||
    /We need to translate/i.test(text)
  );
}

/**
 * Memvalidasi hasil terjemahan LLM: bebas CoT, JSON valid (bila diwajibkan), dan seluruh token fakta wajib tetap utuh.
 */
export function validateTranslatedBookingReply(params: {
  rawOutput: string;
  expectJson: boolean;
  requiredNumericTokens: string[];
}): ValidatedBookingReply {
  const { reply, jsonValid } = extractBookingTranslatorReply(
    params.rawOutput,
    params.expectJson
  );

  if (!jsonValid) {
    return { ok: false, reply, reason: "invalid_json" };
  }
  if (!reply || reply.length < 15 || hasMetaOrCotLeak(reply)) {
    return { ok: false, reply, reason: "cot_leak_or_empty" };
  }

  const normalized = normalizeLocalizedNumerals(reply);
  for (const token of params.requiredNumericTokens) {
    if (!token) continue;
    const unpadded = token.replace(/^0+(?=\d)/, "");
    if (!normalized.includes(token) && !normalized.includes(unpadded)) {
      return { ok: false, reply, reason: `missing_fact_${token}` };
    }
  }

  return { ok: true, reply };
}
