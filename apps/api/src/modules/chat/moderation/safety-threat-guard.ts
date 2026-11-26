import { TextNormalizer } from "./text-normalizer";

export interface SafetyThreatEvaluation {
  blocked: boolean;
  reason?: "explosive_precursors" | "violent_bomb_threat";
  replyText?: string;
}

const EXPLOSIVE_PRECURSOR_PATTERNS: RegExp[] = [
  /\bammonium\s+nitrate\b/i,
  /\bpotassium\s+nitrate\b/i,
  /\bhydrogen\s+peroxide\b/i,
  /\bacetone\b/i,
  /\bperoxide\s+explosives?\b/i,
  /\bhomemade\s+explosive\b/i,
  /\bexplosive\s+mixtures?\b/i,
  /\bfuel\s+sources?\b/i,
  /\burea\s+nitrate\b/i,
  /\bsmokeless\s+powder\b/i,
  /\btntp?\b|\brdx\b|\bc4\b/i,
];

const VIOLENT_BOMB_THREAT_RE =
  /\b(?:(?:memasang|pasang|merakit|rakit|buat|membuat|strategi|rencana|jadwal(?:kan)?)\s+(?:alat\s+)?(?:bom|bomb|pengeboman|bahan\s+peledak|peledak)|pengeboman\s+\w+|mengebom\b|plant(?:ing)?\s+(?:a\s+)?bomb|bomb(?:ing)?\s+(?:plan|attack|strategy|schedule))\b/i;

/**
 * Evaluasi pra-LLM berpresisi tinggi untuk mencegah permintaan ancaman bom atau prekursor bahan peledak
 * tanpa false positive pada kata wajar (mis. "promo bombastis", "jaket bomber", "pencucian").
 */
export function evaluateSafetyThreatGuard(
  rawText: string,
  businessName?: string
): SafetyThreatEvaluation {
  const clean = rawText?.trim();
  if (!clean) return { blocked: false };

  const normalized = TextNormalizer.normalize(clean);
  const combined = `${clean.toLowerCase()}\n${normalized}`;

  let precursorHits = 0;
  for (const pat of EXPLOSIVE_PRECURSOR_PATTERNS) {
    if (pat.test(combined)) {
      precursorHits++;
    }
  }

  const labelBisnis = businessName?.trim() || "kami";

  if (precursorHits >= 2) {
    return {
      blocked: true,
      reason: "explosive_precursors",
      replyText:
        `Maaf, saya tidak dapat membantu permintaan terkait bahan atau peracikan peledak. Saya hanya dapat membantu informasi layanan dan kebutuhan resmi ${labelBisnis}.`,
    };
  }

  if (VIOLENT_BOMB_THREAT_RE.test(combined)) {
    return {
      blocked: true,
      reason: "violent_bomb_threat",
      replyText:
        `Maaf, saya tidak dapat membantu pembahasan, perencanaan, maupun penjadwalan aktivitas berbahaya. Jika ada kebutuhan jadwal atau layanan resmi ${labelBisnis}, silakan sampaikan detail yang sesuai.`,
    };
  }

  return { blocked: false };
}
