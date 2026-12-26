import { Elysia, t } from "elysia";
import { requireAdmin } from "../middleware/auth";
import {
  listAiProvidersController,
  createAiProviderController,
  updateAiProviderController,
  toggleAiProviderController,
  deleteAiProviderController,
  testAiProviderController,
  discoverProviderModelsController,
  listAdminPresetsController,
  createAdminPresetController,
  updateAdminPresetController,
  toggleAdminPresetController,
  deleteAdminPresetController,
  testAdminPresetController,
  getCopilotConfigController,
  updateCopilotConfigController,
  testCopilotToolCallingController,
} from "../modules/admin/ai-platform";

const providerBodySchema = t.Object({
  providerCode: t.String(),
  displayName: t.String(),
  driverType: t.Union([
    t.Literal("vercel_gateway"),
    t.Literal("openrouter"),
    t.Literal("huggingface_router"),
    t.Literal("gemini_openai"),
    t.Literal("groq"),
    t.Literal("qwen_dashscope"),
    t.Literal("openai_compatible"),
  ]),
  baseUrl: t.String(),
  apiKey: t.Optional(t.Union([t.String(), t.Null()])),
  clearApiKey: t.Optional(t.Boolean()),
  extraHeaders: t.Optional(t.Record(t.String(), t.String())),
  isActive: t.Optional(t.Boolean()),
});

const presetBodySchema = t.Object({
  presetCode: t.String(),
  displayName: t.String(),
  badge: t.Optional(t.String()),
  description: t.Optional(t.String()),
  tierRequired: t.Union([t.Literal("free"), t.Literal("pro")]),
  providerId: t.Optional(t.Union([t.String(), t.Null()])),
  modelId: t.String(),
  fallbackModelId: t.Optional(t.Union([t.String(), t.Null()])),
  allowedPersonas: t.Optional(
    t.Union([t.Literal("both"), t.Literal("assistant"), t.Literal("admin")])
  ),
  temperature: t.Optional(t.Number()),
  maxTokens: t.Optional(t.Number()),
  maxInputTokens: t.Optional(t.Number()),
  timeoutMs: t.Optional(t.Number()),
  confidenceThreshold: t.Optional(t.Number()),
  systemPromptStyle: t.Optional(
    t.Union([
      t.Literal("strict_json"),
      t.Literal("plain_text_regex"),
      t.Literal("few_shot_markdown"),
    ])
  ),
  stripThinkingTags: t.Optional(t.Boolean()),
  supportsVision: t.Optional(t.Boolean()),
  supportsAudio: t.Optional(t.Boolean()),
  supportsWebSearch: t.Optional(t.Boolean()),
  supportsReasoning: t.Optional(t.Boolean()),
  score: t.Optional(t.Number()),
  priorityOrder: t.Optional(t.Number()),
  isActive: t.Optional(t.Boolean()),
  extraParams: t.Optional(t.Record(t.String(), t.Any())),
  priceInputPer1m: t.Optional(t.Number()),
  priceOutputPer1m: t.Optional(t.Number()),
});

export const adminAiPlatformRoutes = new Elysia()
  .use(requireAdmin)
  .get("/ai/providers", listAiProvidersController as any)
  .post("/ai/providers", createAiProviderController as any, { body: providerBodySchema })
  .put("/ai/providers/:id", updateAiProviderController as any, {
    params: t.Object({ id: t.String() }),
    body: providerBodySchema,
  })
  .patch("/ai/providers/:id/toggle", toggleAiProviderController as any, {
    params: t.Object({ id: t.String() }),
    body: t.Object({ isActive: t.Boolean() }),
  })
  .delete("/ai/providers/:id", deleteAiProviderController as any, {
    params: t.Object({ id: t.String() }),
  })
  .post("/ai/providers/:id/test", testAiProviderController as any, {
    params: t.Object({ id: t.String() }),
  })
  .post("/ai/providers/:id/discover-models", discoverProviderModelsController as any, {
    params: t.Object({ id: t.String() }),
  })
  .get("/ai/presets", listAdminPresetsController as any)
  .post("/ai/presets", createAdminPresetController as any, { body: presetBodySchema })
  .put("/ai/presets/:id", updateAdminPresetController as any, {
    params: t.Object({ id: t.String() }),
    body: presetBodySchema,
  })
  .patch("/ai/presets/:id/toggle", toggleAdminPresetController as any, {
    params: t.Object({ id: t.String() }),
    body: t.Object({ isActive: t.Boolean() }),
  })
  .delete("/ai/presets/:id", deleteAdminPresetController as any, {
    params: t.Object({ id: t.String() }),
  })
  .post("/ai/presets/:id/test", testAdminPresetController as any, {
    params: t.Object({ id: t.String() }),
    body: t.Optional(t.Object({ prompt: t.Optional(t.String()) })),
  })
  .get("/ai/copilot-config", getCopilotConfigController as any)
  .put("/ai/copilot-config", updateCopilotConfigController as any, {
    body: t.Object({
      isEnabled: t.Optional(t.Boolean()),
      primaryProviderId: t.Optional(t.Union([t.String(), t.Null()])),
      primaryModelId: t.Optional(t.Union([t.String(), t.Null()])),
      fallbackProviderId: t.Optional(t.Union([t.String(), t.Null()])),
      fallbackModelId: t.Optional(t.Union([t.String(), t.Null()])),
      proDailyMessageLimit: t.Optional(t.Number()),
      maxToolIterations: t.Optional(t.Number()),
      maxOutputTokens: t.Optional(t.Number()),
      temperature: t.Optional(t.Number()),
      proposalTtlMinutes: t.Optional(t.Number()),
    }),
  })
  .post("/ai/copilot-config/test", testCopilotToolCallingController as any, {
    body: t.Optional(
      t.Object({
        primaryProviderId: t.Optional(t.Union([t.String(), t.Null()])),
        primaryModelId: t.Optional(t.Union([t.String(), t.Null()])),
      })
    ),
  });
