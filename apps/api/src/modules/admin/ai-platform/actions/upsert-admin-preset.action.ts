import type { Tx } from "../../../../db/client";
import { sanitizeProviderCode, type UpsertAdminPresetInput } from "../ai-platform.types";

function clampNum(val: number | undefined, min: number, max: number, fallback: number): number {
  if (typeof val !== "number" || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

export async function upsertAdminPresetAction(
  tx: Tx,
  input: UpsertAdminPresetInput,
  adminId?: string | null
) {
  const presetCode = sanitizeProviderCode(input.presetCode || "");
  if (!presetCode || presetCode.length < 2) {
    throw new Error("Kode preset wajib minimal 2 karakter (contoh: gemini-direct-flash).");
  }

  const displayName = (input.displayName || "").trim();
  const modelId = (input.modelId || "").trim();
  if (!displayName || !modelId) {
    throw new Error("Nama tampilan dan Model ID wajib diisi.");
  }

  const tierRequired = input.tierRequired === "pro" ? "pro" : "free";
  const badge = (input.badge || (tierRequired === "free" ? "Gratis" : "Pro Multimodal")).trim();
  const description = (
    input.description ||
    "Model AI terintegrasi untuk operasional bisnis Meseid."
  ).trim();

  const allowedPersonas =
    input.allowedPersonas === "assistant" || input.allowedPersonas === "admin"
      ? input.allowedPersonas
      : "both";
  const systemPromptStyle =
    input.systemPromptStyle === "plain_text_regex" ||
    input.systemPromptStyle === "few_shot_markdown"
      ? input.systemPromptStyle
      : "strict_json";

  const temperature = Number(clampNum(input.temperature, 0, 1, 0.2).toFixed(2));
  const maxTokens = Math.round(clampNum(input.maxTokens, 256, 65536, 4000));
  const maxInputTokens = Math.round(clampNum(input.maxInputTokens, 512, 2000000, 16000));
  const timeoutMs = Math.round(clampNum(input.timeoutMs, 5000, 120000, 60000));
  const confidenceThreshold = Number(clampNum(input.confidenceThreshold, 0.5, 1, 0.85).toFixed(2));
  const score = Number(clampNum(input.score, 50, 100, 95).toFixed(1));
  const priorityOrder = Math.round(clampNum(input.priorityOrder, 1, 999, 10));
  const fallbackModelId = input.fallbackModelId?.trim() || null;
  const providerId = input.providerId?.trim() || null;

  if (!providerId) {
    throw new Error("Provider API wajib dipilih dari daftar Provider AI.");
  }

  const [prov] = await tx<{ id: string; provider_code: string }[]>`
    SELECT id, provider_code FROM ai_providers WHERE id = ${providerId}::uuid LIMIT 1;
  `;
  if (!prov) {
    throw new Error("Provider yang dipilih tidak ditemukan.");
  }
  const providerNameForCatalog = prov.provider_code;

  const extraParams =
    typeof input.extraParams === "object" && input.extraParams !== null ? input.extraParams : {};
  const isActive = input.isActive !== undefined ? Boolean(input.isActive) : true;
  const stripThinkingTags = Boolean(input.stripThinkingTags);
  const supportsVision = Boolean(input.supportsVision);
  const supportsAudio = Boolean(input.supportsAudio);
  const supportsWebSearch = Boolean(input.supportsWebSearch);
  const supportsReasoning = input.supportsReasoning !== undefined ? Boolean(input.supportsReasoning) : true;

  let saved: any;
  if (input.id) {
    [saved] = await tx<any[]>`
      UPDATE ai_model_presets
      SET preset_code = ${presetCode},
          display_name = ${displayName},
          badge = ${badge},
          description = ${description},
          tier_required = ${tierRequired},
          provider_id = ${providerId}::uuid,
          model_id = ${modelId},
          fallback_model_id = ${fallbackModelId},
          allowed_personas = ${allowedPersonas},
          temperature = ${temperature},
          max_tokens = ${maxTokens},
          max_input_tokens = ${maxInputTokens},
          timeout_ms = ${timeoutMs},
          confidence_threshold = ${confidenceThreshold},
          system_prompt_style = ${systemPromptStyle},
          strip_thinking_tags = ${stripThinkingTags},
          supports_vision = ${supportsVision},
          supports_audio = ${supportsAudio},
          supports_web_search = ${supportsWebSearch},
          supports_reasoning = ${supportsReasoning},
          score = ${score},
          priority_order = ${priorityOrder},
          is_active = ${isActive},
          extra_params = ${tx.json(extraParams)},
          updated_at = NOW()
      WHERE id = ${input.id}::uuid
      RETURNING id, preset_code, display_name, model_id, tier_required, is_active;
    `;
    if (!saved) {
      throw new Error("Preset model AI tidak ditemukan.");
    }
  } else {
    [saved] = await tx<any[]>`
      INSERT INTO ai_model_presets (
        preset_code, display_name, badge, description, tier_required, provider_id,
        model_id, fallback_model_id, allowed_personas, temperature, max_tokens,
        max_input_tokens, timeout_ms, confidence_threshold, system_prompt_style,
        strip_thinking_tags, supports_vision, supports_audio, supports_web_search,
        supports_reasoning, score, priority_order, is_active, extra_params
      )
      VALUES (
        ${presetCode}, ${displayName}, ${badge}, ${description}, ${tierRequired}, ${providerId}::uuid,
        ${modelId}, ${fallbackModelId}, ${allowedPersonas}, ${temperature}, ${maxTokens},
        ${maxInputTokens}, ${timeoutMs}, ${confidenceThreshold}, ${systemPromptStyle},
        ${stripThinkingTags}, ${supportsVision}, ${supportsAudio}, ${supportsWebSearch},
        ${supportsReasoning}, ${score}, ${priorityOrder}, ${isActive}, ${tx.json(extraParams)}
      )
      RETURNING id, preset_code, display_name, model_id, tier_required, is_active;
    `;
  }

  // Sinkronkan tarif token ke tabel ai_models agar kalkulasi biaya di Token & Biaya & billing akurat
  const priceIn =
    tierRequired === "free" ? 0 : Math.max(0, Number(input.priceInputPer1m || 0));
  const priceOut =
    tierRequired === "free" ? 0 : Math.max(0, Number(input.priceOutputPer1m || 0));

  const [existingCatalog] = await tx<{ id: string }[]>`
    SELECT id FROM ai_models WHERE model_id = ${modelId} LIMIT 1;
  `;
  if (existingCatalog) {
    await tx`
      UPDATE ai_models
      SET provider = ${providerNameForCatalog},
          tier = ${tierRequired},
          enabled = ${isActive},
          price_input_per_1m = ${priceIn},
          price_output_per_1m = ${priceOut},
          updated_at = NOW()
      WHERE id = ${existingCatalog.id}::uuid;
    `;
  } else {
    await tx`
      INSERT INTO ai_models (provider, model_id, tier, currency, enabled, price_input_per_1m, price_output_per_1m)
      VALUES (${providerNameForCatalog}, ${modelId}, ${tierRequired}, 'USD', ${isActive}, ${priceIn}, ${priceOut});
    `;
  }

  await tx`
    INSERT INTO admin_audit_log (admin_id, action, reason, metadata)
    VALUES (
      ${adminId || null}::uuid,
      ${input.id ? "UPDATE_AI_PRESET" : "CREATE_AI_PRESET"},
      ${`${input.id ? "Update" : "Create"} AI model preset ${presetCode}`},
      ${tx.json({
        preset_id: saved.id,
        preset_code: presetCode,
        model_id: modelId,
        provider_id: providerId,
        tier_required: tierRequired,
        supports_vision: supportsVision,
        supports_audio: supportsAudio,
        supports_web_search: supportsWebSearch,
        max_tokens: maxTokens,
        price_input_per_1m: priceIn,
        price_output_per_1m: priceOut,
      })}
    );
  `;

  return saved;
}
