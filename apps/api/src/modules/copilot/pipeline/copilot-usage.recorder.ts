import crypto from "node:crypto";
import { withSystemContext } from "../../../db/client";

/**
 * Mencatat pemakaian token Copilot ke token_usage_logs (feature = 'copilot')
 * agar tampil otomatis di Panel Admin -> Token & Biaya (non-blocking).
 */
export async function recordCopilotTokenUsage(params: {
  ownerId: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
  latencyMs: number;
  status?: "ok" | "error" | "timeout";
}): Promise<void> {
  try {
    const requestId = `copilot_${crypto.randomUUID()}`;
    const inputTokens = Math.max(0, Math.round(params.promptTokens || 0));
    const outputTokens = Math.max(0, Math.round(params.completionTokens || 0));
    const totalTokens = inputTokens + outputTokens;

    await withSystemContext(async (tx) => {
      await tx`
        INSERT INTO token_usage_logs (
          owner_id, request_id, model, feature,
          input_tokens, output_tokens, total_tokens,
          billing_mode, is_guardrail, latency_ms, status
        )
        VALUES (
          ${params.ownerId}::uuid,
          ${requestId},
          ${params.model},
          'copilot',
          ${inputTokens},
          ${outputTokens},
          ${totalTokens},
          'pro_included',
          false,
          ${Math.max(0, Math.round(params.latencyMs || 0))},
          ${params.status || "ok"}
        );
      `;
    });
  } catch {
    // Telemetry tidak boleh menggagalkan balasan utama Copilot
  }
}
