import type { Tx } from "../../../../db/client";
import type { AdminCopilotPlatformConfig } from "../copilot-config.types";

/**
 * Mengambil konfigurasi global Meseid AI Copilot (singleton id = 1) beserta nama provider aktif.
 */
export async function getCopilotPlatformConfigAction(
  tx: Tx
): Promise<AdminCopilotPlatformConfig> {
  const [row] = await tx<any[]>`
    SELECT
      c.is_enabled,
      c.primary_provider_id,
      p1.display_name AS primary_provider_name,
      c.primary_model_id,
      c.fallback_provider_id,
      p2.display_name AS fallback_provider_name,
      c.fallback_model_id,
      c.pro_daily_message_limit,
      c.max_tool_iterations,
      c.max_output_tokens,
      c.temperature,
      c.proposal_ttl_minutes,
      c.last_tool_test_at,
      c.last_tool_test_status,
      c.last_tool_test_latency_ms,
      c.last_tool_test_error,
      c.updated_at
    FROM copilot_platform_config c
    LEFT JOIN ai_providers p1 ON p1.id = c.primary_provider_id
    LEFT JOIN ai_providers p2 ON p2.id = c.fallback_provider_id
    WHERE c.id = 1
    LIMIT 1;
  `;

  if (!row) {
    return {
      isEnabled: true,
      accessPolicy: "pro_only",
      primaryProviderId: null,
      primaryProviderName: null,
      primaryModelId: null,
      fallbackProviderId: null,
      fallbackProviderName: null,
      fallbackModelId: null,
      proDailyMessageLimit: 200,
      maxToolIterations: 4,
      maxOutputTokens: 2048,
      temperature: 0.25,
      proposalTtlMinutes: 15,
      lastToolTestAt: null,
      lastToolTestStatus: null,
      lastToolTestLatencyMs: null,
      lastToolTestError: null,
      updatedAt: new Date().toISOString(),
    };
  }

  return {
    isEnabled: Boolean(row.is_enabled),
    accessPolicy: "pro_only",
    primaryProviderId: row.primary_provider_id ? String(row.primary_provider_id) : null,
    primaryProviderName: row.primary_provider_name ? String(row.primary_provider_name) : null,
    primaryModelId: row.primary_model_id ? String(row.primary_model_id) : null,
    fallbackProviderId: row.fallback_provider_id ? String(row.fallback_provider_id) : null,
    fallbackProviderName: row.fallback_provider_name ? String(row.fallback_provider_name) : null,
    fallbackModelId: row.fallback_model_id ? String(row.fallback_model_id) : null,
    proDailyMessageLimit: Number(row.pro_daily_message_limit ?? 200),
    maxToolIterations: Number(row.max_tool_iterations ?? 4),
    maxOutputTokens: Number(row.max_output_tokens ?? 2048),
    temperature: Number(row.temperature ?? 0.25),
    proposalTtlMinutes: Number(row.proposal_ttl_minutes ?? 15),
    lastToolTestAt: row.last_tool_test_at ? new Date(row.last_tool_test_at).toISOString() : null,
    lastToolTestStatus: row.last_tool_test_status || null,
    lastToolTestLatencyMs:
      typeof row.last_tool_test_latency_ms === "number" ? row.last_tool_test_latency_ms : null,
    lastToolTestError: row.last_tool_test_error ? String(row.last_tool_test_error) : null,
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : new Date().toISOString(),
  };
}
