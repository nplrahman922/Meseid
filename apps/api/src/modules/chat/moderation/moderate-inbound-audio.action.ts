import { AudioTranscriber } from "../../../adapters/ai/audio/audio-transcriber";
import { createModuleLogger } from "../../../logs";
import type { InboundMessageInput } from "../chat.schema";
import type { AccessGateResult } from "../pipeline/access-gate";
import type { ModerationAiCaller } from "./ai-context-verifier";
import {
  HybridModerationEvaluator,
} from "./hybrid-moderation.evaluator";
import { InspectContentAction } from "./inspect-content.action";
import type { ModerationLexiconBundle } from "./lexicons";
import type { ModerationCategory } from "./moderation.types";

const audioModLogger = createModuleLogger("group-audio-moderation");

export type AudioTranscribeFn = (params: {
  audioBase64: string;
  mimeType?: string;
}) => Promise<string | null>;

export interface PendingAudioModeration {
  audioBase64: string;
  mimeType?: string;
  payload: InboundMessageInput;
  isGroup: boolean;
  targetId: string;
  ruleDisplayName: string;
  customBannedWords: string[];
  activeLexicons: ModerationLexiconBundle;
  moderationMode: "smart_ai" | "strict";
  customModerationInstructions?: string | null;
  businessName?: string;
  businessType?: string;
  fallbackAllowedResult: AccessGateResult;
  groupPersona?: "assistant" | "admin";
  effectivePersona?: "assistant" | "admin";
  isVerifiedOwner: boolean;
  supportsAudio?: boolean;
}

/**
 * Mentranskripsi Voice Note masuk dan menjalankan moderasi konten sebelum pesan grup diabaikan oleh trigger gate.
 * Menyimpan teks transkrip ke `preTranscribedAudioText` agar MediaPreprocessor tidak perlu memanggil STT ulang.
 */
export async function moderateInboundAudioAction(
  pending: PendingAudioModeration,
  deps?: { transcribeFn?: AudioTranscribeFn; aiCaller?: ModerationAiCaller }
): Promise<AccessGateResult> {
  if (pending.supportsAudio === false) {
    return pending.fallbackAllowedResult;
  }

  const transcribe = deps?.transcribeFn ?? ((params) => AudioTranscriber.transcribeAudio(params));
  const transcript = await transcribe({
    audioBase64: pending.audioBase64,
    mimeType: pending.mimeType,
  }).catch((err: any) => {
    audioModLogger.warn(`Gagal transkripsi audio untuk moderasi: ${err.message}`);
    return null;
  });

  if (!transcript || !transcript.trim()) {
    return pending.fallbackAllowedResult;
  }

  const cleanTranscript = transcript.trim();
  const senderLabel =
    pending.payload.sender_name || (pending.isGroup ? pending.payload.sender_id : pending.ruleDisplayName);

  const moderation = InspectContentAction.execute({
    text: cleanTranscript,
    senderName: senderLabel,
    isGroup: pending.isGroup,
    customBannedWords: pending.customBannedWords,
    lexicons: pending.activeLexicons,
    moderationEnabled: true,
  });

  if (
    !moderation.isViolation ||
    !moderation.warningReply ||
    !moderation.matchedWord ||
    !moderation.category
  ) {
    return {
      ...pending.fallbackAllowedResult,
      preTranscribedAudioText: cleanTranscript,
    };
  }

  const shouldVerifyWithAi =
    Boolean(moderation.requiresAiVerification) && pending.moderationMode !== "strict";

  if (shouldVerifyWithAi) {
    const res = await HybridModerationEvaluator.resolvePending(
      {
        text: cleanTranscript,
        quotedText: pending.payload.quoted_text,
        matchedWord: moderation.matchedWord,
        category: moderation.category as ModerationCategory,
        warningReply: moderation.warningReply,
        senderName: senderLabel,
        isGroup: pending.isGroup,
        targetId: pending.targetId,
        channel: pending.payload.channel,
        businessName: pending.businessName,
        businessType: pending.businessType,
        customModerationInstructions: pending.customModerationInstructions,
        customBannedWords: pending.customBannedWords,
        fallbackAllowedResult: {
          ...pending.fallbackAllowedResult,
          preTranscribedAudioText: cleanTranscript,
        },
        groupPersona: pending.groupPersona,
        effectivePersona: pending.effectivePersona,
        isVerifiedOwner: pending.isVerifiedOwner,
      },
      deps?.aiCaller
    );
    return { ...res, preTranscribedAudioText: cleanTranscript };
  }

  audioModLogger.info(
    `Pelanggaran moderasi audio terdeteksi [${moderation.category}]: '${moderation.matchedWord}' di '${pending.targetId}'`,
    { channel: pending.payload.channel, targetId: pending.targetId }
  );

  return {
    allowed: true,
    isModerationViolation: true,
    moderationCategory: moderation.category,
    moderationWarningReply: moderation.warningReply,
    moderationMatchedWord: moderation.matchedWord,
    moderationDecisionSource: "hard_block",
    moderatedText: cleanTranscript,
    preTranscribedAudioText: cleanTranscript,
    groupPersona: pending.groupPersona,
    effectivePersona: pending.effectivePersona,
    isVerifiedOwner: pending.isVerifiedOwner,
  };
}
