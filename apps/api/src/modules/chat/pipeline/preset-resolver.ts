import { withSystemContext } from "../../../db/client";
import { decryptBytes } from "../../../lib/crypto";
import { createModuleLogger } from "../../../logs";
import type { AiProviderDriverType, AiProviderRuntimeConfig } from "../../../adapters/ai/types";
import { syncWalletSnapshotAction } from "../../billing/actions/sync-wallet.helper";
import { getOwnerSubscriptionTierAction } from "../../owner/personalisasi/presets/actions/get-owner-subscription-tier.action";
import type { AiModelPresetRecord } from "../../owner/personalisasi/presets/preset.types";
import { resolveDefaultFreePresetRow } from "./default-free-preset.helper";

const resolverLogger = createModuleLogger("preset-resolver");

export const DEFAULT_FREE_PRESET_CODE = "nemotron-free";

function mapPresetRow(row: any): AiModelPresetRecord {
  let providerConfig: AiProviderRuntimeConfig | undefined;
  if (row.provider_id && row.provider_base_url) {
    let decryptedKey: string | null = null;
    if (row.provider_api_key_enc) {
      try {
        decryptedKey = decryptBytes(row.provider_api_key_enc);
      } catch (err: any) {
        resolverLogger.error(`Gagal mendekripsi API key provider ${row.provider_code}: ${err?.message}`);
      }
    }
    const extraHeaders =
      typeof row.provider_extra_headers === "object" && row.provider_extra_headers !== null
        ? row.provider_extra_headers
        : {};
    providerConfig = {
      providerCode: String(row.provider_code || ""),
      driverType: row.provider_driver_type as AiProviderDriverType,
      baseUrl: String(row.provider_base_url),
      apiKey: decryptedKey,
      extraHeaders,
    };
  }

  return {
    id: row.id,
    preset_code: row.preset_code,
    display_name: row.display_name,
    badge: row.badge,
    description: row.description,
    tier_required: row.tier_required,
    model_id: row.model_id,
    fallback_model_id: row.fallback_model_id,
    temperature: Number(row.temperature),
    max_tokens: Number(row.max_tokens),
    max_input_tokens: Number(row.max_input_tokens || 16000),
    timeout_ms: Number(row.timeout_ms || 60000),
    allowed_personas: (row.allowed_personas || "both") as "both" | "assistant" | "admin",
    provider_id: row.provider_id || null,
    provider_config: providerConfig,
    confidence_threshold: Number(row.confidence_threshold),
    system_prompt_style: row.system_prompt_style,
    strip_thinking_tags: Boolean(row.strip_thinking_tags),
    supports_vision: Boolean(row.supports_vision),
    supports_audio: Boolean(row.supports_audio),
    supports_web_search: Boolean(row.supports_web_search),
    supports_reasoning: Boolean(row.supports_reasoning),
    score: Number(row.score),
    extra_params: typeof row.extra_params === "object" && row.extra_params !== null ? row.extra_params : {},
    is_active: Boolean(row.is_active),
    priority_order: Number(row.priority_order || 1),
  };
}

export class PresetResolver {
  /**
   * Menyelesaikan konfigurasi preset model AI dan racikan parameter runtime secara riil dari database.
   * Mendukung resolusi model terpisah antara Asisten Pemilik dan Admin Toko serta multi-provider AI.
   * Melakukan graceful fallback jika preset tidak ditemukan, provider non-aktif, atau akun Pro kedaluwarsa.
   */
  static async resolveRuntimePreset(
    ownerId: string,
    persona: "assistant" | "admin" = "admin"
  ): Promise<AiModelPresetRecord> {
    return await withSystemContext(async (tx) => {
      // 1. Ambil pilihan model yang disimpan owner
      const [botConfig] = await tx<{
        selected_model_id: string | null;
        assistant_model_id: string | null;
        admin_model_id: string | null;
      }[]>`
        SELECT selected_model_id, assistant_model_id, admin_model_id
        FROM bot_configs
        WHERE owner_id = ${ownerId}::uuid
        LIMIT 1;
      `;

      let candidate = DEFAULT_FREE_PRESET_CODE;
      if (persona === "assistant") {
        candidate =
          botConfig?.assistant_model_id?.trim() ||
          botConfig?.selected_model_id?.trim() ||
          DEFAULT_FREE_PRESET_CODE;
      } else {
        candidate =
          botConfig?.admin_model_id?.trim() ||
          DEFAULT_FREE_PRESET_CODE;
      }

      // 2. Query preset aktif + provider aktif (LEFT JOIN ai_providers)
      let [presetRow] = await tx<any[]>`
        SELECT mp.id, mp.preset_code, mp.display_name, mp.badge, mp.description, mp.tier_required,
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
        WHERE (mp.preset_code = ${candidate} OR mp.model_id = ${candidate})
          AND mp.is_active = true
          AND (mp.provider_id IS NULL OR ap.is_active = true)
          AND (mp.allowed_personas = 'both' OR mp.allowed_personas = ${persona})
        LIMIT 1;
      `;

      // Jika candidate tidak ditemukan atau non-aktif, ambil preset Gratis aktif prioritas tertinggi di DB
      if (!presetRow) {
        resolverLogger.warn(`Preset / Model '${candidate}' tidak ditemukan atau non-aktif. Memakai preset Gratis aktif teratas dari DB.`, {
          ownerId,
          candidate,
        });

        presetRow = await resolveDefaultFreePresetRow(tx, persona);
      }

      if (!presetRow) {
        throw new Error(
          "Tidak ada preset model AI Gratis yang aktif pada Admin Panel. Aktifkan minimal satu provider dan model Gratis di menu Provider & Model AI."
        );
      }

      const preset = mapPresetRow(presetRow);

      // 3. Validasi hak akses tier Pro + ketersediaan kredit USD Pro (> $0.00)
      if (preset.tier_required === "pro") {
        const subInfo = await getOwnerSubscriptionTierAction(tx, ownerId);
        const wallet = subInfo.is_pro ? await syncWalletSnapshotAction(tx, ownerId) : null;
        const creditExhausted = Boolean(wallet?.creditExhausted);

        if (!subInfo.is_pro || creditExhausted) {
          resolverLogger.warn(
            !subInfo.is_pro
              ? `Owner ${ownerId} berada di paket '${subInfo.plan_name}' (bukan Pro aktif) tetapi mencoba memakai Pro preset '${preset.preset_code}'. Melakukan graceful fallback ke preset Gratis aktif DB.`
              : `Saldo kredit AI Pro owner ${ownerId} habis ($0.00). Mengalihkan sementara runtime preset '${preset.preset_code}' ke preset Gratis aktif DB.`,
            { ownerId, candidate, plan: subInfo.plan_name, creditExhausted }
          );

          const freeRow = await resolveDefaultFreePresetRow(tx, persona);
          if (freeRow) {
            return mapPresetRow(freeRow);
          }
        }
      }

      return preset;
    });
  }
}
