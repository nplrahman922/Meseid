import { withSystemContext } from "../../../db/client";
import type { AiUsageStats } from "../../../adapters/ai/types";
import { recordAiUsageUsdAction, type UsageFeatureType } from "./record-ai-usage-usd.action";

export interface QueuedAiUsage {
  suffix: string;
  model: string;
  feature: UsageFeatureType;
  usage?: AiUsageStats;
  isGuardrail?: boolean;
  latencyMs?: number;
}

/**
 * Mengumpulkan seluruh pemakaian AI dalam satu giliran chat (Generator R1/R2 & Guardrail R1/R2)
 * lalu menyimpannya secara atomik ke PostgreSQL tanpa menambah kompleksitas orchestrator.
 */
export async function flushCollectedAiUsage(
  ownerId: string,
  baseRequestId: string,
  entries: QueuedAiUsage[]
): Promise<void> {
  if (!entries || entries.length === 0) return;

  await withSystemContext(async (tx) => {
    for (const item of entries) {
      await recordAiUsageUsdAction(tx, {
        ownerId,
        requestId: `${baseRequestId}:${item.suffix}`,
        model: item.model,
        feature: item.feature,
        providerCostUsd: item.usage?.cost ?? 0,
        isGuardrail: Boolean(item.isGuardrail),
        inputTokens: item.usage?.prompt_tokens ?? 0,
        outputTokens: item.usage?.completion_tokens ?? 0,
        latencyMs: item.latencyMs ?? 0,
      });
    }
  });
}
