import type { Tx } from "../../../../db/client";
import type { AiProviderDriverType } from "../../../../adapters/ai/types";
import type { AdminAiPresetItem } from "../ai-platform.types";

export async function listAdminPresetsAction(tx: Tx): Promise<AdminAiPresetItem[]> {
  const rows = await tx<any[]>`
    SELECT
      mp.id,
      mp.preset_code,
      mp.display_name,
      mp.badge,
      mp.description,
      mp.tier_required,
      mp.provider_id,
      ap.provider_code,
      ap.display_name AS provider_display_name,
      ap.driver_type AS provider_driver_type,
      COALESCE(ap.is_active, true) AS provider_is_active,
      mp.model_id,
      mp.fallback_model_id,
      mp.allowed_personas,
      mp.temperature,
      mp.max_tokens,
      mp.max_input_tokens,
      mp.timeout_ms,
      mp.confidence_threshold,
      mp.system_prompt_style,
      mp.strip_thinking_tags,
      mp.supports_vision,
      mp.supports_audio,
      mp.supports_web_search,
      mp.supports_reasoning,
      mp.score,
      mp.priority_order,
      mp.is_active,
      mp.extra_params,
      mp.updated_at,
      COALESCE(am.price_input_per_1m, 0)::numeric(18,6)::text AS price_input_per_1m,
      COALESCE(am.price_output_per_1m, 0)::numeric(18,6)::text AS price_output_per_1m,
      fn_count_preset_usage(mp.preset_code, mp.model_id) AS active_owner_count
    FROM ai_model_presets mp
    LEFT JOIN ai_providers ap ON ap.id = mp.provider_id
    LEFT JOIN LATERAL (
      SELECT price_input_per_1m, price_output_per_1m
      FROM ai_models
      WHERE model_id = mp.model_id
      ORDER BY updated_at DESC
      LIMIT 1
    ) am ON true
    ORDER BY mp.priority_order ASC, mp.created_at ASC;
  `;

  return rows.map((r) => {
    const supportsVision = Boolean(r.supports_vision);
    const supportsAudio = Boolean(r.supports_audio);
    const modalityType: "LLM" | "VLM" | "LMM" =
      supportsVision && supportsAudio ? "LMM" : supportsVision ? "VLM" : "LLM";

    return {
      id: String(r.id),
      presetCode: String(r.preset_code),
      displayName: String(r.display_name),
      badge: String(r.badge),
      description: String(r.description),
      tierRequired: r.tier_required as "free" | "pro",
      providerId: r.provider_id ? String(r.provider_id) : null,
      providerCode: r.provider_code ? String(r.provider_code) : "unassigned",
      providerDisplayName: r.provider_display_name
        ? String(r.provider_display_name)
        : "Belum Ditautkan ke Provider",
      providerDriverType: (r.provider_driver_type || "openai_compatible") as AiProviderDriverType,
      providerIsActive: Boolean(r.provider_is_active),
      modelId: String(r.model_id),
      fallbackModelId: r.fallback_model_id ? String(r.fallback_model_id) : null,
      allowedPersonas: (r.allowed_personas || "both") as "both" | "assistant" | "admin",
      temperature: Number(r.temperature),
      maxTokens: Number(r.max_tokens),
      maxInputTokens: Number(r.max_input_tokens || 16000),
      timeoutMs: Number(r.timeout_ms || 60000),
      confidenceThreshold: Number(r.confidence_threshold),
      systemPromptStyle: r.system_prompt_style as
        | "strict_json"
        | "plain_text_regex"
        | "few_shot_markdown",
      stripThinkingTags: Boolean(r.strip_thinking_tags),
      supportsVision,
      supportsAudio,
      supportsWebSearch: Boolean(r.supports_web_search),
      supportsReasoning: Boolean(r.supports_reasoning),
      modalityType,
      score: Number(r.score),
      priorityOrder: Number(r.priority_order),
      isActive: Boolean(r.is_active),
      extraParams:
        typeof r.extra_params === "object" && r.extra_params !== null ? r.extra_params : {},
      priceInputPer1m: Number(r.price_input_per_1m || 0),
      priceOutputPer1m: Number(r.price_output_per_1m || 0),
      activeOwnerCount: Number(r.active_owner_count || 0),
      updatedAt: new Date(r.updated_at).toISOString(),
    };
  });
}
