import { DEFAULT_AI_CHECK_TERMS, getDefaultLexicons } from "./lexicons";
import { PatternMatcher } from "./pattern-matcher";
import { TextNormalizer, type NormalizedTextVariants } from "./text-normalizer";
import { WarningFormatter } from "./warning-formatter";
import type {
  ModerationCategory,
  ModerationInspectionInput,
  ModerationInspectionResult,
} from "./moderation.types";

/**
 * Aksi Pemeriksaan Konten & Moderasi Teks Cepat (< 0.1 ms).
 * Mengutamakan Hard-Block (kata kustom owner, spam, vulgar mutlak) sebelum Soft-Flag (kata ambigu).
 */
export class InspectContentAction {
  private static findCategoryMatch(
    variants: NormalizedTextVariants,
    words: string[],
    category: ModerationCategory,
    aiCheckSet: Set<string>,
    senderName?: string
  ): { hard?: ModerationInspectionResult; soft?: ModerationInspectionResult } {
    let soft: ModerationInspectionResult | undefined;

    for (const word of words) {
      if (!PatternMatcher.matches(variants, word)) continue;

      const isSoft = aiCheckSet.has(word.trim().toLowerCase());
      if (!isSoft) {
        return {
          hard: {
            isViolation: true,
            category,
            matchedWord: word,
            warningReply: WarningFormatter.formatWarning(category, senderName),
            requiresAiVerification: false,
          },
        };
      }

      if (!soft) {
        soft = {
          isViolation: true,
          category,
          matchedWord: word,
          warningReply: WarningFormatter.formatWarning(category, senderName),
          requiresAiVerification: true,
        };
      }
    }

    return { soft };
  }

  static execute(input: ModerationInspectionInput): ModerationInspectionResult {
    if (!input.text || input.moderationEnabled === false) {
      return { isViolation: false };
    }

    const variants = TextNormalizer.buildVariants(input.text);
    const lexicons = input.lexicons ?? getDefaultLexicons();
    const aiCheckSet = new Set(
      (lexicons.aiCheckTerms ?? DEFAULT_AI_CHECK_TERMS).map((w) => w.trim().toLowerCase())
    );

    // 1. Prioritas Utama: Kata Terlarang Kustom Owner (selalu Hard-Block)
    if (input.customBannedWords && input.customBannedWords.length > 0) {
      for (const banned of input.customBannedWords) {
        const cleanBanned = TextNormalizer.normalize(banned).trim();
        const rawBanned = banned.trim().toLowerCase();
        if (
          (cleanBanned && PatternMatcher.matches(variants, cleanBanned)) ||
          (rawBanned && PatternMatcher.matches(variants, rawBanned))
        ) {
          return {
            isViolation: true,
            category: "custom",
            matchedWord: banned,
            warningReply: WarningFormatter.formatWarning("custom", input.senderName),
            requiresAiVerification: false,
          };
        }
      }
    }

    // 2. Scan seluruh kategori global; pastikan Hard-Block selalu mengalahkan Soft-Flag
    const checks: Array<{ category: ModerationCategory; words: string[] }> = [
      { category: "sara", words: lexicons.sara },
      { category: "spam", words: lexicons.spam },
      { category: "profanity", words: lexicons.profanity },
    ];

    let firstSoftMatch: ModerationInspectionResult | undefined;
    for (const check of checks) {
      const { hard, soft } = this.findCategoryMatch(
        variants,
        check.words,
        check.category,
        aiCheckSet,
        input.senderName
      );
      if (hard) return hard;
      if (soft && !firstSoftMatch) firstSoftMatch = soft;
    }

    if (firstSoftMatch) {
      return firstSoftMatch;
    }

    return { isViolation: false };
  }
}
