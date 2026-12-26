import { AiCotCleaner } from "../../../adapters/ai/sanitizer/ai-cot-cleaner";
import { withSystemContext } from "../../../db/client";
import { createModuleLogger } from "../../../logs";
import {
  recordUnansweredQuestionAction,
  type RejectionReason,
} from "../../owner/kb/actions/record-unanswered-question.action";
import type { GuardrailValidationResult } from "../guardrail.service";
import { resolveOwnerSalutation } from "./owner-salutation.resolver";
import { publishOwnerRealtimeEvent } from "../../realtime";

const fallbackLogger = createModuleLogger("discussion-fallback");

export async function recordUnansweredQuestionSafely(
  ownerId: string,
  questionText: string,
  options?: { channel?: string; reason?: RejectionReason }
): Promise<void> {
  try {
    await withSystemContext(async (tx) => {
      await recordUnansweredQuestionAction(tx, ownerId, questionText, options);
    });
    publishOwnerRealtimeEvent(ownerId, ["kb", "beranda"], "unanswered_question_recorded");
  } catch (err: any) {
    fallbackLogger.warn("Gagal merekam unanswered question:", { error: err.message });
  }
}

export async function resolveDiscussionRound2FallbackReply(params: {
  ownerId: string;
  ownerName?: string | null;
  customPersonaPrompt?: string;
  ownerSalutation?: string;
  userMessage: string;
  channel?: string;
  isCustomer: boolean;
  auditRound2: GuardrailValidationResult;
}): Promise<string> {
  if (params.isCustomer) {
    const reason: RejectionReason =
      params.auditRound2.violationType === "hallucination"
        ? "missing_kb"
        : params.auditRound2.violationType === "leakage"
        ? "leakage"
        : "fallback";
    await recordUnansweredQuestionSafely(params.ownerId, params.userMessage, {
      channel: params.channel,
      reason,
    });
  }

  if (
    params.auditRound2.correctedReply &&
    !AiCotCleaner.isEnglishMonologue(params.auditRound2.correctedReply)
  ) {
    return params.auditRound2.correctedReply;
  }

  const salutation =
    params.ownerSalutation ||
    resolveOwnerSalutation({
      assistantPersonaPrompt: params.customPersonaPrompt,
      ownerName: params.ownerName,
    });

  return params.isCustomer
    ? "Mohon maaf Kak, saat ini kami belum dapat memberikan informasi yang akurat mengenai hal tersebut. Silakan tanyakan hal lain seputar produk atau layanan resmi kami ya Kak."
    : `Mohon maaf ${salutation}, asisten sedang mengalami sedikit kendala dalam merumuskan balasan yang tepat untuk permintaan ini. Apakah ada kebutuhan bisnis atau hal lain yang bisa asisten bantu?`;
}

export function buildDiscussionEmergencyReply(params: {
  isCustomer: boolean;
  ownerSalutation?: string;
  customPersonaPrompt?: string;
  ownerName?: string | null;
}): string {
  const salutation =
    params.ownerSalutation ||
    resolveOwnerSalutation({
      assistantPersonaPrompt: params.customPersonaPrompt,
      ownerName: params.ownerName,
    });
  return params.isCustomer
    ? "Mohon maaf Kak, sistem kami sedang mengalami sedikit gangguan. Silakan coba sesaat lagi ya."
    : `Mohon maaf ${salutation}, terjadi sedikit gangguan koneksi pada sistem asisten saat memproses balasan.`;
}
