import { withSystemContext, type Tx } from "../../../db/client";
import { decryptBytes } from "../../../lib/crypto";
import { env } from "../../../config/env";
import type { AiProviderDriverType } from "../../../adapters/ai/types";

export const PRESET_WITH_PROVIDER_COLUMNS = `
  mp.id, mp.preset_code, mp.display_name, mp.badge, mp.description, mp.tier_required,
  mp.model_id, mp.fallback_model_id, mp.temperature, mp.max_tokens, mp.max_input_tokens,
  mp.timeout_ms, mp.allowed_personas, mp.provider_id, mp.confidence_threshold,
  mp.system_prompt_style, mp.strip_thinking_tags, mp.supports_vision, mp.supports_audio,
  mp.supports_web_search, mp.supports_reasoning, mp.score, mp.extra_params, mp.is_active,
  mp.priority_order,
  ap.provider_code, ap.driver_type AS provider_driver_type,
  ap.base_url AS provider_base_url, ap.api_key_enc AS provider_api_key_enc,
  ap.extra_headers AS provider_extra_headers
`;

/**
 * Mengambil preset Gratis aktif dengan prioritas tertinggi dari PostgreSQL
 * (tidak lagi mengunci ke satu nama model statis seperti nemotron-free).
 */
export async function resolveDefaultFreePresetRow(
  tx: Tx,
  persona: "assistant" | "admin" = "admin"
): Promise<any | null> {
  const [row] = await tx<any[]>`
    SELECT
      mp.id, mp.preset_code, mp.display_name, mp.badge, mp.description, mp.tier_required,
      mp.model_id, mp.fallback_model_id, mp.temperature, mp.max_tokens, mp.max_input_tokens,
      mp.timeout_ms, mp.allowed_personas, mp.provider_id, mp.confidence_threshold,
      mp.system_prompt_style, mp.strip_thinking_tags, mp.supports_vision, mp.supports_audio,
      mp.supports_web_search, mp.supports_reasoning, mp.score, mp.extra_params, mp.is_active,
      mp.priority_order,
      ap.provider_code, ap.driver_type AS provider_driver_type,
      ap.base_url AS provider_base_url, ap.api_key_enc AS provider_api_key_enc,
      ap.extra_headers AS provider_extra_headers
    FROM ai_model_presets mp
    LEFT JOIN ai_providers ap ON ap.id = mp.provider_id
    WHERE mp.tier_required = 'free'
      AND mp.is_active = true
      AND (mp.provider_id IS NULL OR ap.is_active = true)
    ORDER BY
      CASE WHEN mp.allowed_personas IN ('both', ${persona}) THEN 0 ELSE 1 END ASC,
      mp.priority_order ASC,
      mp.created_at ASC
    LIMIT 1;
  `;

  return row || null;
}

export interface ActiveDbProviderCred {
  providerCode: string;
  driverType: AiProviderDriverType;
  baseUrl: string;
  apiKey: string;
}

/**
 * Mengambil kredensial provider AI aktif dari PostgreSQL (tabel ai_providers)
 * untuk kebutuhan internal seperti AudioTranscriber / ModelCatalog tanpa bergantung pada .env.
 */
export async function resolveActiveDbProviderCredentials(
  preferredDrivers: AiProviderDriverType[] = ["vercel_gateway", "openrouter", "openai_compatible"]
): Promise<ActiveDbProviderCred | null> {
  try {
    return await withSystemContext(async (tx) => {
      const rows = await tx<any[]>`
        SELECT provider_code, driver_type, base_url, api_key_enc
        FROM ai_providers
        WHERE is_active = true
          AND api_key_enc IS NOT NULL
        ORDER BY created_at ASC;
      `;

      for (const driver of preferredDrivers) {
        const matched = rows.find((r) => r.driver_type === driver);
        if (matched?.api_key_enc) {
          return {
            providerCode: String(matched.provider_code),
            driverType: matched.driver_type as AiProviderDriverType,
            baseUrl: String(matched.base_url || "").replace(/\/+$/, ""),
            apiKey: decryptBytes(matched.api_key_enc),
          };
        }
      }

      if (rows[0]?.api_key_enc) {
        return {
          providerCode: String(rows[0].provider_code),
          driverType: rows[0].driver_type as AiProviderDriverType,
          baseUrl: String(rows[0].base_url || "").replace(/\/+$/, ""),
          apiKey: decryptBytes(rows[0].api_key_enc),
        };
      }
      return null;
    });
  } catch {
    if (env.AI_PROVIDER_API_KEY) {
      return {
        providerCode: "vercel-gateway",
        driverType: "vercel_gateway",
        baseUrl: env.AI_GATEWAY_URL,
        apiKey: env.AI_PROVIDER_API_KEY,
      };
    }
    return null;
  }
}
