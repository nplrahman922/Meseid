import { getPersonalisasi } from "../../../owner/personalisasi/actions/get-personalisasi.action";
import { listActivePresetsAction } from "../../../owner/personalisasi/presets/actions/list-active-presets.action";
import { getOwnerSubscriptionTierAction } from "../../../owner/personalisasi/presets/actions/get-owner-subscription-tier.action";
import type { CopilotToolDefinition } from "../tool.types";

export const listAvailableBotModelsTool: CopilotToolDefinition = {
  name: "ai_model_list_available",
  tier: "read",
  targetDomain: "persona",
  traceLabel: "Membaca daftar Model AI Bot yang tersedia",
  description:
    "Membaca daftar preset model AI aktif yang tersedia untuk bot pelanggan (Admin Toko) dan asisten internal owner, lengkap dengan model yang sedang aktif digunakan saat ini.",
  parameters: {
    type: "object",
    properties: {},
    additionalProperties: false,
  },
  async executeRead(ctx) {
    const [config, presets, sub] = await Promise.all([
      getPersonalisasi(ctx.tx, ctx.ownerId),
      listActivePresetsAction(ctx.tx),
      getOwnerSubscriptionTierAction(ctx.tx, ctx.ownerId),
    ]);

    return {
      summary: `Tersedia ${presets.length} preset model AI aktif (paket ${sub.is_pro ? "Pro" : "Free"}).`,
      data: {
        currentSelection: {
          customerBotModelId: config?.admin_model_id || config?.selected_model_id || null,
          assistantBotModelId: config?.assistant_model_id || config?.selected_model_id || null,
        },
        subscription: {
          planName: sub.plan_name,
          isPro: sub.is_pro,
        },
        availableModels: presets.map((p) => ({
          presetCode: p.preset_code,
          displayName: p.display_name,
          modelId: p.model_id,
          badge: p.badge,
          tierRequired: p.tier_required,
          allowedPersonas: p.allowed_personas || "both",
          supportsVision: p.supports_vision,
          supportsAudio: p.supports_audio,
          supportsReasoning: p.supports_reasoning,
        })),
      },
    };
  },
};
