import type { Tx } from "../../../db/client";
import { createModuleLogger } from "../../../logs";

const usageLogger = createModuleLogger("billing-usage-meter");

export type UsageFeatureType =
  | "chat"
  | "ocr"
  | "report"
  | "audio"
  | "guardrail"
  | "moderation"
  | "behavior"
  | "simulate"
  | "translate";

export interface RecordAiUsageUsdInput {
  ownerId: string;
  requestId: string;
  model: string;
  feature: UsageFeatureType;
  providerCostUsd?: number;
  isGuardrail?: boolean;
  inputTokens?: number;
  outputTokens?: number;
  latencyMs?: number;
}

/**
 * Mencatat penggunaan token & memotong kredit USD secara atomik melalui `fn_consume_credit_usd`.
 * Untuk `isGuardrail` atau `free` model, mengikuti ketentuan billing Pro (1.25x) vs Free (1.0x weekly policy).
 */
export async function recordAiUsageUsdAction(
  tx: Tx,
  input: RecordAiUsageUsdInput
) {
  const safeReqId = input.requestId.slice(0, 180);
  const cost = Number.isFinite(input.providerCostUsd) ? Math.max(0, Number(input.providerCostUsd)) : 0;

  try {
    const [row] = await tx<any[]>`
      SELECT * FROM fn_consume_credit_usd(
        ${input.ownerId}::uuid,
        ${safeReqId},
        ${input.model || "unknown"},
        ${input.feature},
        ${cost}::numeric,
        ${Boolean(input.isGuardrail)},
        ${Math.max(0, Math.round(input.inputTokens || 0))}::integer,
        ${Math.max(0, Math.round(input.outputTokens || 0))}::integer,
        ${Math.max(0, Math.round(input.latencyMs || 0))}::integer
      );
    `;
    return {
      recorded: Boolean(row?.recorded),
      billingMode: String(row?.billing_mode || "free_weekly"),
      billedCostUsd: Number(row?.billed_cost_usd || 0),
      remainingProUsd: Number(row?.remaining_pro_usd || 0),
      remainingFreeWeeklyUsd: Number(row?.remaining_free_weekly_usd || 0),
      creditExhausted: Boolean(row?.credit_exhausted),
    };
  } catch (err: any) {
    usageLogger.warn(`Gagal mencatat usage USD (${safeReqId}): ${err?.message || err}`);
    return null;
  }
}
