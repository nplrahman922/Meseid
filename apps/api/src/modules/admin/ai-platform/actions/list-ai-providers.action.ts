import type { Tx } from "../../../../db/client";
import { env } from "../../../../config/env";
import type { AiProviderDriverType } from "../../../../adapters/ai/types";
import type { AdminAiProviderItem } from "../ai-platform.types";

export interface ListAiProvidersResult {
  providers: AdminAiProviderItem[];
  defaultEnvGateway: {
    baseUrl: string;
    hasApiKey: boolean;
    apiKeyHint: string | null;
  } | null;
}

export async function listAiProvidersAction(tx: Tx): Promise<ListAiProvidersResult> {
  const rows = await tx<any[]>`
    SELECT
      ap.id,
      ap.provider_code,
      ap.display_name,
      ap.driver_type,
      ap.base_url,
      (ap.api_key_enc IS NOT NULL) AS has_api_key,
      ap.api_key_hint,
      ap.extra_headers,
      ap.is_active,
      ap.last_tested_at,
      ap.last_test_status,
      ap.last_test_latency_ms,
      ap.last_test_error,
      ap.created_at,
      ap.updated_at,
      count(mp.id)::int AS preset_count
    FROM ai_providers ap
    LEFT JOIN ai_model_presets mp ON mp.provider_id = ap.id
    GROUP BY ap.id
    ORDER BY ap.is_active DESC, ap.created_at ASC;
  `;

  const hasDbVercel = rows.some((r) => r.driver_type === "vercel_gateway");
  const envKey = env.AI_PROVIDER_API_KEY?.trim() || "";
  const envHint =
    envKey.length > 8
      ? `${envKey.slice(0, 4)}••••${envKey.slice(-4)}`
      : envKey
      ? "••••"
      : null;

  return {
    providers: rows.map((r) => ({
      id: String(r.id),
      providerCode: String(r.provider_code),
      displayName: String(r.display_name),
      driverType: r.driver_type as AiProviderDriverType,
      baseUrl: String(r.base_url),
      hasApiKey: Boolean(r.has_api_key),
      apiKeyHint: r.api_key_hint ? String(r.api_key_hint) : null,
      extraHeaders:
        typeof r.extra_headers === "object" && r.extra_headers !== null ? r.extra_headers : {},
      isActive: Boolean(r.is_active),
      presetCount: Number(r.preset_count || 0),
      lastTestedAt: r.last_tested_at ? new Date(r.last_tested_at).toISOString() : null,
      lastTestStatus: r.last_test_status || null,
      lastTestLatencyMs:
        typeof r.last_test_latency_ms === "number" ? r.last_test_latency_ms : null,
      lastTestError: r.last_test_error ? String(r.last_test_error) : null,
      createdAt: new Date(r.created_at).toISOString(),
      updatedAt: new Date(r.updated_at).toISOString(),
    })),
    defaultEnvGateway:
      !hasDbVercel && envKey.length > 0
        ? {
            baseUrl: env.AI_GATEWAY_URL,
            hasApiKey: true,
            apiKeyHint: envHint,
          }
        : null,
  };
}
