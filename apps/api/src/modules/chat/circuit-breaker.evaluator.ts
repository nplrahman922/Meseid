import { AiCotCleaner } from "../../adapters/ai/sanitizer/ai-cot-cleaner";
import { resolveOwnerSalutation } from "./pipeline/owner-salutation.resolver";
import type { GuardrailValidationInput, GuardrailValidationResult } from "./guardrail.service";

export const MAX_CIRCUIT_BREAKER_CHAR_LENGTH = 3000;

/**
 * CircuitBreakerEvaluator:
 * Mendeteksi monolog CoT bahasa Inggris serta respons overthinking yang melebihi batas panjang.
 * Model dengan kapabilitas pencarian web aktif dibebaskan dari batas jumlah kata (tetap dibatasi 3.000 karakter).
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
    const isDocOrAnalysisRequest = /\b(?:laporan|dokumen|faktur|invoice|sop|tabel|rekap|jurnal|neraca|buku besar|analisis|ringkasan|jelaskan secara detail|rincian lengkap|daftar|list|script|kode|coding|python|buatkan|hitung)\b/i.test(input.userMessage);
    const userWords = input.userMessage.trim().split(/\s+/).filter(Boolean).length;
    const isCasualOrShortQuery = userWords <= 12;

    const isOverthinkingMonologue =
      !isDocOrAnalysisRequest &&
      (input.supportsWebSearch
        ? trimmedDraft.length > MAX_CIRCUIT_BREAKER_CHAR_LENGTH
        : (isCasualOrShortQuery && (wordCount > 100 || trimmedDraft.length > 700)) ||
          wordCount > 180 ||
          trimmedDraft.length > MAX_CIRCUIT_BREAKER_CHAR_LENGTH);

    const hasCotLeakage = CircuitBreakerEvaluator.detectCotLeakage(trimmedDraft);

    if (!isOverthinkingMonologue && !hasCotLeakage) {
      return null;
    }

    const ownerSalutation = resolveOwnerSalutation({ assistantPersonaPrompt: input.customPersonaPrompt });
    const defaultReply = !isCustomer
      ? `Halo ${ownerSalutation}! 👑 EnBee siap melayani. Ada kebutuhan operasional atau pembukuan yang bisa EnBee bantu hari ini?`
      : "Halo Kak! Ada yang bisa kami bantu seputar produk atau layanan kami hari ini?";

    const cleaned = AiCotCleaner.cleanThinkingArtifacts(trimmedDraft);
    const cleanedWords = cleaned.split(/\s+/).filter(Boolean).length;
    const withinLengthLimit = input.supportsWebSearch
      ? cleaned.length <= MAX_CIRCUIT_BREAKER_CHAR_LENGTH
      : cleanedWords <= 100 && cleaned.length <= MAX_CIRCUIT_BREAKER_CHAR_LENGTH;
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
          ? `Word-count/length circuit breaker: Balasan melebihi batas wajar (${wordCount} kata, ${trimmedDraft.length} karakter)`
          : "CoT circuit breaker: Draf terdeteksi monolog proses berpikir internal model",
        critique: "Draf balasan berupa monolog/overthinking internal dan tidak layak dikirim ke pengguna.",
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
