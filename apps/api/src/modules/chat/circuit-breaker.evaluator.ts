import { AiCotCleaner } from "../../adapters/ai/sanitizer/ai-cot-cleaner";
import { resolveOwnerSalutation } from "./pipeline/owner-salutation.resolver";
import type { GuardrailValidationInput, GuardrailValidationResult } from "./guardrail.service";

export const MAX_CIRCUIT_BREAKER_CHAR_LENGTH = 3000;

/**
 * CircuitBreakerEvaluator:
 * Mendeteksi monolog CoT bahasa Inggris, kebocoran JSON mentah, serta draf ekstrem
 * di atas batas aman karakter pesan chat (MAX_CIRCUIT_BREAKER_CHAR_LENGTH).
 * Tidak lagi memakai pemotongan jumlah kata berbasis regex agar jawaban katalog/penjelasan valid tidak terblokir.
 */
export class CircuitBreakerEvaluator {
  static detectCotLeakage(trimmedDraft: string): boolean {
    return (
      AiCotCleaner.isEnglishMonologue(trimmedDraft) ||
      /The user is asking\b/i.test(trimmedDraft) ||
      /Let me review\b/i.test(trimmedDraft) ||
      /In my previous response\b/i.test(trimmedDraft) ||
      /Format requirements:\b/i.test(trimmedDraft) ||
      /Let me compose the reply:/i.test(trimmedDraft)
    );
  }

  static evaluate(
    input: GuardrailValidationInput
  ): { result: GuardrailValidationResult; meta: { wordCount: number; draftLength: number; isOverthinkingMonologue: boolean; hasCotLeakage: boolean } } | null {
    const isCustomer = input.persona === "admin";
    const trimmedDraft = (input.draftReply || "").trim();
    const wordCount = trimmedDraft.split(/\s+/).filter(Boolean).length;

    const isOverthinkingMonologue = trimmedDraft.length > MAX_CIRCUIT_BREAKER_CHAR_LENGTH;
    const hasRawJsonArtifact =
      trimmedDraft.startsWith("{") && /"reply"\s*:/.test(trimmedDraft);
    const hasCotLeakage =
      CircuitBreakerEvaluator.detectCotLeakage(trimmedDraft) || hasRawJsonArtifact;

    if (!isOverthinkingMonologue && !hasCotLeakage) {
      return null;
    }

    const ownerSalutation = resolveOwnerSalutation({ assistantPersonaPrompt: input.customPersonaPrompt });
    const botLabel = input.botName?.trim() || "Asisten Bisnis";
    const defaultReply = !isCustomer
      ? `Halo ${ownerSalutation}! ${botLabel} siap melayani. Ada kebutuhan operasional atau pembukuan yang bisa dibantu hari ini?`
      : "Halo Kak! Ada yang bisa kami bantu seputar produk atau layanan kami hari ini?";

    const cleaned = AiCotCleaner.cleanThinkingArtifacts(trimmedDraft);
    const withinLengthLimit = cleaned.length <= MAX_CIRCUIT_BREAKER_CHAR_LENGTH;
    const isCleanUsable =
      cleaned.length > 5 &&
      !AiCotCleaner.isEnglishMonologue(cleaned) &&
      withinLengthLimit &&
      !cleaned.startsWith("{");

    const finalCorrected = isCleanUsable ? cleaned : defaultReply;

    return {
      result: {
        isValid: false,
        confidenceScore: 1.0,
        violationType: "corrupted",
        actionDirective: "sanitize_clean",
        reason: isOverthinkingMonologue
          ? `Length circuit breaker: Balasan melebihi batas maksimal ${MAX_CIRCUIT_BREAKER_CHAR_LENGTH} karakter (${wordCount} kata, ${trimmedDraft.length} karakter)`
          : "CoT circuit breaker: Draf terdeteksi monolog proses berpikir internal atau JSON mentah",
        critique: "Draf balasan berupa monolog/artefak internal dan tidak layak dikirim ke pengguna.",
        correctedReply: finalCorrected,
        judgeModel: "circuit-breaker-engine",
      },
      meta: {
        wordCount,
        draftLength: trimmedDraft.length,
        isOverthinkingMonologue,
        hasCotLeakage,
      },
    };
  }
}
