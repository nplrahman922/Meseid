import { withSystemContext } from "../../../db/client";
import { decryptBytes } from "../../../lib/crypto";
import type { AiProviderDriverType, AiProviderRuntimeConfig } from "../../../adapters/ai/types";

export interface ResolvedCopilotRuntimeConfig {
  isEnabled: boolean;
  primaryModelId: string;
  primaryProvider: AiProviderRuntimeConfig;
  fallbackModelId: string | null;
  fallbackProvider: AiProviderRuntimeConfig | null;
  proDailyMessageLimit: number;
  maxToolIterations: number;
  maxOutputTokens: number;
  temperature: number;
  proposalTtlMinutes: number;
}

function toRuntimeProvider(row: any): AiProviderRuntimeConfig | null {
  if (!row || !row.is_active) return null;
  const apiKey = row.api_key_enc ? decryptBytes(row.api_key_enc) : null;
  const isLocal = row.driver_type === "openai_compatible" && !apiKey;
  if (!apiKey && !isLocal) return null;
  return {
    providerCode: String(row.provider_code),
    driverType: row.driver_type as AiProviderDriverType,
    baseUrl: String(row.base_url || "").replace(/\/+$/, ""),
    apiKey,
    extraHeaders:
      typeof row.extra_headers === "object" && row.extra_headers !== null ? row.extra_headers : {},
  };
}

/**
 * Meresolusikan konfigurasi model utama & fallback Copilot dari PostgreSQL (system context agar
 * API key terenkripsi tidak pernah terekspos ke role meseid_owner_ctx).
 */
export async function resolveCopilotRuntimeConfig(): Promise<ResolvedCopilotRuntimeConfig> {
  return await withSystemContext(async (tx) => {
    const [cfg] = await tx<any[]>`
      SELECT is_enabled, primary_provider_id, primary_model_id,
             fallback_provider_id, fallback_model_id,
             pro_daily_message_limit, max_tool_iterations, max_output_tokens,
             temperature, proposal_ttl_minutes
      FROM copilot_platform_config
      WHERE id = 1
      LIMIT 1;
    `;

    if (!cfg || !cfg.is_enabled) {
      throw new Error("Asisten Copilot AI sedang dinonaktifkan oleh Administrator platform.");
    }
    if (!cfg.primary_provider_id || !cfg.primary_model_id) {
      throw new Error(
        "Model AI untuk Asisten Copilot belum dikonfigurasi oleh Administrator di menu Provider & Model AI."
      );
    }

    const providerIds = [cfg.primary_provider_id, cfg.fallback_provider_id].filter(Boolean);
    const providerRows = await tx<any[]>`
      SELECT id, provider_code, driver_type, base_url, api_key_enc, extra_headers, is_active
      FROM ai_providers
      WHERE id = ANY(${providerIds}::uuid[]);
    `;
    const byId = new Map(providerRows.map((r) => [String(r.id), r]));

    const primaryProvider = toRuntimeProvider(byId.get(String(cfg.primary_provider_id)));
    if (!primaryProvider) {
      throw new Error("Provider AI utama Copilot tidak aktif atau API key belum valid.");
    }

    const fallbackProvider =
      cfg.fallback_provider_id && cfg.fallback_model_id
        ? toRuntimeProvider(byId.get(String(cfg.fallback_provider_id)))
        : null;

    return {
      isEnabled: Boolean(cfg.is_enabled),
      primaryModelId: String(cfg.primary_model_id).trim(),
      primaryProvider,
      fallbackModelId: fallbackProvider && cfg.fallback_model_id ? String(cfg.fallback_model_id).trim() : null,
      fallbackProvider,
      proDailyMessageLimit: Number(cfg.pro_daily_message_limit ?? 200),
      maxToolIterations: Number(cfg.max_tool_iterations ?? 4),
      maxOutputTokens: Number(cfg.max_output_tokens ?? 2048),
      temperature: Number(cfg.temperature ?? 0.25),
      proposalTtlMinutes: Number(cfg.proposal_ttl_minutes ?? 15),
    };
  });
}
