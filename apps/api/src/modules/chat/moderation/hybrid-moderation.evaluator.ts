import { createModuleLogger } from "../../../logs";
import type { AccessGateResult } from "../pipeline/access-gate";
import { AiContextVerifier, type ModerationAiCaller } from "./ai-context-verifier";
import type { ModerationCategory } from "./moderation.types";

const hybridLogger = createModuleLogger("hybrid-moderation");

export interface PendingHybridModeration {
  text: string;
  quotedText?: string;
  matchedWord: string;
  category: ModerationCategory;
  warningReply: string;
  senderName?: string;
  isGroup: boolean;
  targetId: string;
  channel: string;
  businessName?: string;
  businessType?: string;
  customModerationInstructions?: string | null;
  customBannedWords?: string[];
  fallbackAllowedResult: AccessGateResult;
  groupPersona?: "assistant" | "admin";
  effectivePersona?: "assistant" | "admin";
  isVerifiedOwner?: boolean;
}

/**
 * Menjalankan Tahap 2 Moderasi Kontekstual (AI Context Verifier) di luar transaksi database
 * lalu menggabungkan keputusannya dengan aturan trigger grup (mention/reply vs langsung jawab).
 */
export class HybridModerationEvaluator {
  static async resolvePending(
    pending: PendingHybridModeration,
    aiCaller?: ModerationAiCaller
  ): Promise<AccessGateResult> {
    const verdict = await AiContextVerifier.verify({
      text: pending.text,
      quotedText: pending.quotedText,
      matchedWord: pending.matchedWord,
      category: pending.category,
      senderName: pending.senderName,
      businessName: pending.businessName,
      businessType: pending.businessType,
      customModerationInstructions: pending.customModerationInstructions,
      customBannedWords: pending.customBannedWords,
      isGroup: pending.isGroup,
      aiCaller,
    });

    if (verdict.isViolation) {
      hybridLogger.info(
        `Pelanggaran moderasi dikonfirmasi AI [${pending.category}]: '${pending.matchedWord}' di '${pending.targetId}' (${verdict.reason})`,
        { channel: pending.channel, targetId: pending.targetId, category: pending.category }
      );

      return {
        allowed: true,
        isModerationViolation: true,
        moderationCategory: pending.category,
        moderationWarningReply: pending.warningReply,
        moderationMatchedWord: pending.matchedWord,
        moderationDecisionSource: "ai_verified",
        moderationAiReason: verdict.reason,
        moderatedText: pending.text,
        groupPersona: pending.groupPersona,
        effectivePersona: pending.effectivePersona,
        isVerifiedOwner: pending.isVerifiedOwner,
      };
    }

    hybridLogger.info(
      `Kata ambigu '${pending.matchedWord}' di-bypass oleh AI Context Verifier (${verdict.reason})`,
      { channel: pending.channel, targetId: pending.targetId, fallbackApplied: verdict.fallbackApplied }
    );

    return pending.fallbackAllowedResult;
  }
}
