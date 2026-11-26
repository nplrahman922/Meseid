import type { Tx } from "../../../db/client";
import type { InboundMessageInput } from "../chat.schema";
import type { AccessGateResult } from "../pipeline/access-gate";
import type { PendingHybridModeration } from "./hybrid-moderation.evaluator";
import { InspectContentAction } from "./inspect-content.action";
import { LexiconCacheLoader } from "./lexicon-cache.loader";

export interface EvaluateTextModerationParams {
  tx: Tx;
  text: string;
  payload: InboundMessageInput;
  isGroup: boolean;
  targetId: string;
  ruleDisplayName: string;
  ownerRow?: { business_name: string | null; business_type: string | null };
  botConfig?: {
    banned_words?: any;
    group_moderation_mode?: "smart_ai" | "strict";
    group_moderation_instructions?: string | null;
  };
  fallbackAllowedResult: AccessGateResult;
  groupPersona?: "assistant" | "admin";
  effectivePersona?: "assistant" | "admin";
  isVerifiedOwner: boolean;
}

export type TextModerationOutcome =
  | AccessGateResult
  | { pendingModeration: PendingHybridModeration }
  | null;

/**
 * Mengevaluasi teks terhadap lexicons & kata terlarang owner secara seragam untuk jalur grup maupun personal.
 */
export async function evaluateTextModerationAction(
  params: EvaluateTextModerationParams
): Promise<TextModerationOutcome> {
  const cleanText = params.text.trim();
  if (!cleanText) return null;

  const customBannedWords: string[] = Array.isArray(params.botConfig?.banned_words)
    ? params.botConfig.banned_words.map(String)
    : [];
  const activeLexicons = await LexiconCacheLoader.getActiveLexicons(params.tx);

  const moderation = InspectContentAction.execute({
    text: cleanText,
    senderName: params.payload.sender_name || (params.isGroup ? params.payload.sender_id : params.ruleDisplayName),
    isGroup: params.isGroup,
    customBannedWords,
    lexicons: activeLexicons,
    moderationEnabled: true,
  });

  if (
    !moderation.isViolation ||
    !moderation.warningReply ||
    !moderation.matchedWord ||
    !moderation.category
  ) {
    return null;
  }

  const shouldVerifyWithAi =
    Boolean(moderation.requiresAiVerification) &&
    params.botConfig?.group_moderation_mode !== "strict";

  if (shouldVerifyWithAi) {
    return {
      pendingModeration: {
        text: cleanText,
        quotedText: params.payload.quoted_text,
        matchedWord: moderation.matchedWord,
        category: moderation.category,
        warningReply: moderation.warningReply,
        senderName: params.payload.sender_name || (params.isGroup ? params.payload.sender_id : params.ruleDisplayName),
        isGroup: params.isGroup,
        targetId: params.targetId,
        channel: params.payload.channel,
        businessName: params.ownerRow?.business_name || undefined,
        businessType: params.ownerRow?.business_type || undefined,
        customModerationInstructions: params.botConfig?.group_moderation_instructions,
        customBannedWords,
        fallbackAllowedResult: params.fallbackAllowedResult,
        groupPersona: params.groupPersona,
        effectivePersona: params.effectivePersona,
        isVerifiedOwner: params.isVerifiedOwner,
      },
    };
  }

  return {
    allowed: true,
    isModerationViolation: true,
    moderationCategory: moderation.category,
    moderationWarningReply: moderation.warningReply,
    moderationMatchedWord: moderation.matchedWord,
    moderationDecisionSource: "hard_block",
    moderatedText: cleanText,
    groupPersona: params.groupPersona,
    effectivePersona: params.effectivePersona,
    isVerifiedOwner: params.isVerifiedOwner,
  };
}
