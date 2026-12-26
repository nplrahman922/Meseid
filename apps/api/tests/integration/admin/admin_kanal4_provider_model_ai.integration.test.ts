import { describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { adminSql, withAdminContext, withOwnerContext } from "../../../src/db/client";
import { WebSearchToolsBuilder } from "../../../src/adapters/ai/client/web-search-tools.builder";
import { PresetResolver } from "../../../src/modules/chat/pipeline/preset-resolver";
import { listActivePresetsAction } from "../../../src/modules/owner/personalisasi/presets/actions/list-active-presets.action";
import {
  createAiProviderController,
  deleteAiProviderController,
  listAiProvidersController,
  toggleAiProviderController,
  createAdminPresetController,
  deleteAdminPresetController,
  listAdminPresetsController,
  toggleAdminPresetController,
  parseProviderRateLimitHint,
} from "../../../src/modules/admin/ai-platform";

describe("Admin Panel Kanal 4: Provider & Model AI (Multi-Provider & Multimodal Zero-Regression)", () => {
  it("1. Skema ai_providers & seluruh berkas ai-platform + runtime chat mematuhi AGENTS.md (< 400 baris)", () => {
    const tblPath = path.resolve(__dirname, "../../../src/db/schema/02_tables/04_billing_ai.sql");
    const fnPath = path.resolve(__dirname, "../../../src/db/schema/04_functions/08_ai_platform_fn.sql");
    expect(fs.existsSync(tblPath)).toBe(true);
    expect(fs.existsSync(fnPath)).toBe(true);
    const tblSql = fs.readFileSync(tblPath, "utf8");
    const fnSql = fs.readFileSync(fnPath, "utf8");
    expect(tblSql).toContain("ai_providers");
    expect(fnSql).toContain("fn_is_ai_provider_active");
    expect(fnSql).toContain("fn_count_preset_usage");

    const checked = [
      "../../../src/adapters/ai/types.ts",
      "../../../src/adapters/ai/ai.adapter.ts",
      "../../../src/adapters/ai/client/gateway-client.ts",
      "../../../src/adapters/ai/client/web-search-tools.builder.ts",
      "../../../src/adapters/ai/extractor/chat-extractor.ts",
      "../../../src/modules/chat/pipeline/preset-resolver.ts",
      "../../../src/modules/chat/pipeline/discussion-orchestrator.ts",
      "../../../src/modules/admin/ai-platform/ai-platform.types.ts",
      "../../../src/modules/admin/ai-platform/actions/list-ai-providers.action.ts",
      "../../../src/modules/admin/ai-platform/actions/upsert-ai-provider.action.ts",
      "../../../src/modules/admin/ai-platform/actions/toggle-delete-ai-provider.action.ts",
      "../../../src/modules/admin/ai-platform/actions/test-and-discover-provider.action.ts",
      "../../../src/modules/admin/ai-platform/actions/list-admin-presets.action.ts",
      "../../../src/modules/admin/ai-platform/actions/upsert-admin-preset.action.ts",
      "../../../src/modules/admin/ai-platform/actions/manage-admin-preset.action.ts",
      "../../../src/modules/admin/ai-platform/controllers/providers-crud.controller.ts",
      "../../../src/modules/admin/ai-platform/controllers/providers-probe.controller.ts",
      "../../../src/modules/admin/ai-platform/controllers/presets-crud.controller.ts",
      "../../../src/modules/admin/ai-platform/controllers/presets-test.controller.ts",
      "../../../src/routes/admin-ai-platform.ts",
      "../../../src/routes/admin.ts",
    ];
    for (const rel of checked) {
      const lines = fs.readFileSync(path.resolve(__dirname, rel), "utf8").split("\n").length;
      expect(lines).toBeLessThanOrEqual(400);
    }
  });

  it("2. Zero-Regression WebSearchToolsBuilder: Vercel tetap aktif, provider non-Vercel tidak dikirim vercel:* tool", () => {
    const baseOpts = {
      model: "google/gemini-2.5-flash",
      messages: [{ role: "user" as const, content: "cek harga emas" }],
      web_search_config: { enabled: true, extra_params: { search_grounding: true } },
    };

    // Default (tanpa providerConfig) -> tetap pasang vercel:perplexity_search
    const vercelDefault = WebSearchToolsBuilder.applyForModel("google/gemini-2.5-flash", baseOpts);
    expect(vercelDefault.tools?.length).toBe(1);
    expect((vercelDefault.tools?.[0] as any)?.type).toBe("vercel:perplexity_search");

    // Non-Vercel (OpenRouter / Gemini Direct / Groq / Qwen DashScope) -> tidak pasang vercel:*
    for (const driverType of ["openrouter", "gemini_openai", "groq", "qwen_dashscope"] as const) {
      const external = WebSearchToolsBuilder.applyForModel("gemini-2.5-flash", {
        ...baseOpts,
        providerConfig: { driverType, baseUrl: "https://example.com/v1", apiKey: "test-key" },
      });
      expect(external.tools).toBeUndefined();
    }
  });

  it("3. Zero-Regression PresetResolver & CRUD Provider/Preset Multimodal di bawah RLS meseid_admin_ctx", async () => {
    const [adminUser] = await adminSql<{ id: string }[]>`SELECT id FROM users WHERE role = 'admin' LIMIT 1;`;
    const adminId = adminUser?.id || "00000000-0000-0000-0000-000000000001";
    const [realOwner] = await adminSql<{ id: string; user_id: string }[]>`
      SELECT id, user_id FROM owners LIMIT 1;
    `;

    // Pastikan preset owner eksisting masih resolve mulus tanpa provider_config (default Vercel .env)
    if (realOwner) {
      const resolved = await PresetResolver.resolveRuntimePreset(realOwner.id, "assistant");
      expect(resolved.model_id.length).toBeGreaterThan(0);
      expect(resolved.is_active).toBe(true);
    }

    const suffix = Date.now().toString(36);
    const testProvCode = `test-or-${suffix}`;
    const testPresetCode = `test-vlm-${suffix}`;

    // 3a. Create provider dengan API Key terenkripsi
    const createProvSet: { status?: number | string } = {};
    const createProvRes: any = await createAiProviderController({
      runAdminTx: (fn) => withAdminContext(adminId, fn),
      set: createProvSet,
      session: { userId: adminId },
      body: {
        providerCode: testProvCode,
        displayName: "Test OpenRouter Multimodal",
        driverType: "openrouter",
        baseUrl: "https://openrouter.ai/api/v1",
        apiKey: "sk-or-v1-secret-test-998877",
        extraHeaders: { "X-Title": "Meseid Test" },
        isActive: true,
      },
    });
    expect(createProvSet.status).toBeUndefined();
    const provId = createProvRes.provider.id;
    expect(createProvRes.provider.hasApiKey).toBe(true);
    expect(createProvRes.provider.apiKeyHint).toBe("sk-o••••8877");

    // 3b. List provider tidak pernah membocorkan raw key
    const listProvRes: any = await listAiProvidersController({
      runAdminTx: (fn) => withAdminContext(adminId, fn),
      set: {},
    });
    expect(JSON.stringify(listProvRes).includes("sk-or-v1-secret-test-998877")).toBe(false);

    // 3c. Create preset multimodal LMM (Vision + Audio) terhubung ke provider baru
    const createPresetSet: { status?: number | string } = {};
    const createPresetRes: any = await createAdminPresetController({
      runAdminTx: (fn) => withAdminContext(adminId, fn),
      set: createPresetSet,
      session: { userId: adminId },
      body: {
        presetCode: testPresetCode,
        displayName: "Qwen VL Test Multimodal",
        badge: "Multimodal Uji",
        description: "Preset uji multimodal",
        tierRequired: "pro",
        providerId: provId,
        modelId: "qwen/qwen2.5-vl-72b-instruct",
        allowedPersonas: "both",
        supportsVision: true,
        supportsAudio: true,
        supportsWebSearch: false,
        supportsReasoning: true,
        maxTokens: 3500,
        maxInputTokens: 32000,
        timeoutMs: 45000,
        priceInputPer1m: 0.4,
        priceOutputPer1m: 0.8,
        isActive: true,
      },
    });
    expect(createPresetSet.status).toBeUndefined();
    const presetId = createPresetRes.preset.id;

    // 3d. List presets mengembalikan modalityType = LMM & tarif sinkron dari ai_models
    const listPresetsRes: any = await listAdminPresetsController({
      runAdminTx: (fn) => withAdminContext(adminId, fn),
      set: {},
    });
    const foundPreset = listPresetsRes.presets.find((p: any) => p.id === presetId);
    expect(foundPreset).toBeDefined();
    expect(foundPreset.modalityType).toBe("LMM");
    expect(foundPreset.priceInputPer1m).toBeCloseTo(0.4, 4);

    // 3e. Saat provider dinonaktifkan, listActivePresetsAction di sisi Owner otomatis menyembunyikan preset tersebut
    await toggleAiProviderController({
      runAdminTx: (fn) => withAdminContext(adminId, fn),
      set: {},
      session: { userId: adminId },
      params: { id: provId },
      body: { isActive: false },
    });
    if (realOwner) {
      const ownerPresets = await withOwnerContext(realOwner.id, realOwner.user_id, (tx) =>
        listActivePresetsAction(tx)
      );
      expect(ownerPresets.some((p) => p.preset_code === testPresetCode)).toBe(false);
    }

    // 3f. Proteksi: nemotron-free tidak boleh dinonaktifkan
    const nemotron = listPresetsRes.presets.find((p: any) => p.presetCode === "nemotron-free");
    if (nemotron) {
      const guardSet: { status?: number | string } = {};
      await toggleAdminPresetController({
        runAdminTx: (fn) => withAdminContext(adminId, fn),
        set: guardSet,
        session: { userId: adminId },
        params: { id: nemotron.id },
        body: { isActive: false },
      });
      expect(guardSet.status).toBe(400);
    }

    // 3g. Cleanup data uji (preset -> provider -> catalog row)
    await deleteAdminPresetController({
      runAdminTx: (fn) => withAdminContext(adminId, fn),
      set: {},
      session: { userId: adminId },
      params: { id: presetId },
    });
    await deleteAiProviderController({
      runAdminTx: (fn) => withAdminContext(adminId, fn),
      set: {},
      session: { userId: adminId },
      params: { id: provId },
    });
    await adminSql`DELETE FROM ai_models WHERE model_id = 'qwen/qwen2.5-vl-72b-instruct' AND provider = ${testProvCode};`;
  });

  it("4. Security Boundary: meseid_owner_ctx DITOLAK TOTAL membaca tabel ai_providers", async () => {
    const [realOwner] = await adminSql<{ id: string; user_id: string }[]>`
      SELECT id, user_id FROM owners LIMIT 1;
    `;
    if (!realOwner) return;

    let blocked = false;
    try {
      await withOwnerContext(realOwner.id, realOwner.user_id, async (tx) => {
        await tx`SELECT id, api_key_enc FROM ai_providers LIMIT 1;`;
      });
    } catch {
      blocked = true;
    }
    expect(blocked).toBe(true);
  });

  it("5. parseProviderRateLimitHint mendeteksi OTPM Groq (Limit 1000 -> saran 800), TPM, & HTTP 402", () => {
    const groqErr =
      "HTTP 429: Request too large for model qwen/qwen3.8-27b on output tokens per minute (OTPM): Limit 1000, Requested 3581.";
    const hint = parseProviderRateLimitHint(groqErr, 16000);
    expect(hint?.limitKind).toBe("otpm");
    expect(hint?.detectedLimitTokens).toBe(1000);
    expect(hint?.suggestedMaxTokens).toBe(800);

    const hfErr = "HTTP 402: Payment Required - insufficient credits";
    const hfHint = parseProviderRateLimitHint(hfErr, 2000);
    expect(hfHint?.limitKind).toBe("quota");
  });
});
