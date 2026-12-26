import { withOwnerContext } from "../../../db/client";
import { findScopedPendingScheduleAction, type ScheduleDraftScope } from "./schedule-draft-scope.helper";
import { ScheduleOwnerConfirmationHandler } from "./schedule-owner-confirmation.handler";
import type { ChannelOwnerResolution } from "./owner-resolver";

const CONFIRM_RE =
  /^(?:(?:ya|iya|iyap?|yup|yep|ok|oke|okay|siap|boleh|gas|gaskan)\s+)?(?:ya|iya|iyap?|yup|yep|ok|oke|okay|gas|gaskan|setuju|simpan(?:\s+semua)?|lanjut(?:kan)?|confirm|yes|siap|boleh|masukin(?:\s+semua)?|jadwalkan(?:\s+semua)?|sinkronkan(?:\s+semua)?|はい|好|好的)[!.,?🙏👍✅]*$/i;

const CANCEL_RE =
  /^(?:batal|batalkan|cancel|tidak|ga|gak|nggak|engga|enggak|jangan|gak\s+jadi|nggak\s+jadi|no|nope)[!.,?❌]*$/i;

export function detectFastScheduleDecision(rawText: string): "confirm" | "cancel" | null {
  const cleaned = rawText
    .replace(/^@\S+\s+/i, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned || cleaned.length > 36) return null;
  if (CONFIRM_RE.test(cleaned)) return "confirm";
  if (CANCEL_RE.test(cleaned)) return "cancel";
  return null;
}

/**
 * Fast-path deterministik untuk konfirmasi ("Ya"/"Oke") atau pembatalan ("Batal") draf jadwal Owner
 * sebelum memanggil MemoryWindowReader, LLM utama, maupun Guardrail.
 */
export async function tryProcessOwnerScheduleFastPath(params: {
  owner: ChannelOwnerResolution;
  userMessage: string;
  draftScope: ScheduleDraftScope;
}): Promise<{ handled: boolean; replyText?: string; decision?: "confirm" | "cancel" }> {
  const decision = detectFastScheduleDecision(params.userMessage);
  if (!decision) {
    return { handled: false };
  }

  const hasPending = await withOwnerContext(params.owner.owner_id, params.owner.user_id, async (tx) => {
    const action = await findScopedPendingScheduleAction(tx, params.owner.owner_id, params.draftScope);
    return Boolean(action);
  });

  if (!hasPending) {
    return { handled: false };
  }

  const outcome = await ScheduleOwnerConfirmationHandler.processPendingDecision(
    params.owner,
    decision,
    params.draftScope
  );
  if (outcome.handled && outcome.replyText) {
    return { handled: true, replyText: outcome.replyText, decision };
  }
  return { handled: false };
}
