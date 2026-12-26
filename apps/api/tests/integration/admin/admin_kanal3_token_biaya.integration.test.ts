import { describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { adminSql, withAdminContext } from "../../../src/db/client";
import { getAdminTokenAnalyticsController } from "../../../src/modules/admin/controllers/get-admin-token-analytics.controller";
import { normalizeTokenAnalyticsQuery } from "../../../src/modules/admin/actions/get-admin-token-summary.action";
import {
  detectProviderVendor,
  getAdminProviderCreditsController,
} from "../../../src/modules/admin/ai-platform";

describe("Admin Panel Kanal 3: Token & Biaya AI (Metadata-Only & RLS)", () => {
  it("1. Seluruh berkas modul backend token-biaya mematuhi AGENTS.md (< 400 baris)", () => {
    const checked = [
      "../../../src/modules/admin/admin-token-analytics.types.ts",
      "../../../src/modules/admin/actions/get-admin-token-summary.action.ts",
      "../../../src/modules/admin/actions/list-admin-model-telemetry.action.ts",
      "../../../src/modules/admin/actions/list-admin-top-token-owners.action.ts",
      "../../../src/modules/admin/controllers/get-admin-token-analytics.controller.ts",
      "../../../src/modules/admin/ai-platform/actions/probe-provider-credits.helper.ts",
      "../../../src/modules/admin/ai-platform/actions/get-provider-credits-summary.action.ts",
      "../../../src/modules/admin/ai-platform/controllers/get-provider-credits.controller.ts",
      "../../../src/modules/admin/index.ts",
      "../../../src/routes/admin.ts",
    ];
    for (const rel of checked) {
      const lines = fs.readFileSync(path.resolve(__dirname, rel), "utf8").split("\n").length;
      expect(lines).toBeLessThanOrEqual(400);
    }
  });

  it("2. normalizeTokenAnalyticsQuery memvalidasi periode preset, days legacy, custom range, feature & billingMode", () => {
    const custom = normalizeTokenAnalyticsQuery({
      period: "custom",
      from: "2026-11-20",
      to: "2026-11-15",
      feature: "guardrail",
      billingMode: "pro_wallet",
    });
    expect(custom.periodKey).toBe("custom");
    expect(custom.fromDate).toBe("2026-11-15");
    expect(custom.toDate).toBe("2026-11-20");
    expect(custom.feature).toBe("guardrail");
    expect(custom.billingMode).toBe("pro_wallet");

    const legacy = normalizeTokenAnalyticsQuery({ days: "7", feature: "invalid", billingMode: "bad" });
    expect(legacy.periodKey).toBe("7d");
    expect(legacy.feature).toBe("all");
    expect(legacy.billingMode).toBe("all");
  });

  it("3. getAdminTokenAnalyticsController berjalan penuh di bawah RLS meseid_admin_ctx", async () => {
    const [adminUser] = await adminSql<{ id: string }[]>`
      SELECT id FROM users WHERE role = 'admin' LIMIT 1;
    `;
    const adminUserId = adminUser?.id || "00000000-0000-0000-0000-000000000001";

    for (const period of ["today", "7d", "30d", "month"] as const) {
      const set: { status?: number | string } = {};
      const res: any = await getAdminTokenAnalyticsController({
        runAdminTx: (fn) => withAdminContext(adminUserId, fn),
        query: { period },
        set,
      });

      expect(set.status).toBeUndefined();
      expect(res.status).toBe("ok");
      expect(res.period.key).toBe(period);
      expect(res.fx.rateIdr).toBeGreaterThan(0);

      expect(typeof res.summary.requestsCount).toBe("number");
      expect(typeof res.summary.freeTokens).toBe("number");
      expect(typeof res.summary.paidTokens).toBe("number");
      expect(typeof res.summary.avgInputTokensPerReq).toBe("number");
      expect(typeof res.summary.providerCostUsd).toBe("number");
      expect(typeof res.summary.billedCostUsd).toBe("number");
      expect(res.summary.marginUsd).toBeCloseTo(
        res.summary.billedCostUsd - res.summary.providerCostUsd,
        5
      );
      expect(res.summary.p95LatencyMs).toBeGreaterThanOrEqual(0);

      expect(typeof res.reconciliation.proDeductedUsd).toBe("number");
      expect(typeof res.reconciliation.totalSubsidyUsd).toBe("number");
      expect(Array.isArray(res.dailyTrend)).toBe(true);
      expect(Array.isArray(res.models)).toBe(true);
      expect(Array.isArray(res.byFeature)).toBe(true);
      expect(Array.isArray(res.topOwners)).toBe(true);

      // Pastikan tidak ada request_id atau isi pesan yang bocor
      const serialized = JSON.stringify(res);
      expect(serialized.includes("request_id")).toBe(false);
    }

    // Uji filter feature=guardrail & billingMode=pro_wallet
    const filteredSet: { status?: number | string } = {};
    const filtered: any = await getAdminTokenAnalyticsController({
      runAdminTx: (fn) => withAdminContext(adminUserId, fn),
      query: { period: "30d", feature: "guardrail", billingMode: "pro_wallet" },
      set: filteredSet,
    });
    expect(filteredSet.status).toBeUndefined();
    expect(filtered.filters.feature).toBe("guardrail");
    expect(filtered.filters.billingMode).toBe("pro_wallet");
    for (const m of filtered.models) {
      expect(m.feature).toBe("guardrail");
    }
  });

  it("4. Zero-Knowledge Boundary: meseid_admin_ctx tetap ditolak membaca isi chat & KB", async () => {
    let chatBlocked = false;
    try {
      await withAdminContext("00000000-0000-0000-0000-000000000001", async (tx) => {
        await tx`SELECT content FROM conversation_messages LIMIT 1;`;
      });
    } catch {
      chatBlocked = true;
    }
    expect(chatBlocked).toBe(true);

    let kbBlocked = false;
    try {
      await withAdminContext("00000000-0000-0000-0000-000000000001", async (tx) => {
        await tx`SELECT content FROM knowledge_base LIMIT 1;`;
      });
    } catch {
      kbBlocked = true;
    }
    expect(kbBlocked).toBe(true);
  });

  it("5. detectProviderVendor & getAdminProviderCreditsController mengenali Vercel, OpenRouter, Alibaba Qwen, Groq, Gemini, DeepSeek", async () => {
    expect(detectProviderVendor("vercel_ai_gateway", "vercel_gateway", "https://ai-gateway.vercel.sh/v1")).toBe("vercel");
    expect(detectProviderVendor("openrouter", "openrouter", "https://openrouter.ai/api/v1")).toBe("openrouter");
    expect(detectProviderVendor("qwen_alibaba", "openai_compatible", "https://dashscope-intl.aliyuncs.com/compatible-mode/v1")).toBe("alibaba_qwen");
    expect(detectProviderVendor("deepseek", "openai_compatible", "https://api.deepseek.com/v1")).toBe("deepseek");
    expect(detectProviderVendor("groq", "groq", "https://api.groq.com/openai/v1")).toBe("groq");
    expect(detectProviderVendor("gemini", "google_gemini", "https://generativelanguage.googleapis.com")).toBe("gemini");

    const [adminUser] = await adminSql<{ id: string }[]>`
      SELECT id FROM users WHERE role = 'admin' LIMIT 1;
    `;
    const adminUserId = adminUser?.id || "00000000-0000-0000-0000-000000000001";
    const set: { status?: number | string } = {};
    const creditsRes: any = await getAdminProviderCreditsController({
      runAdminTx: (fn) => withAdminContext(adminUserId, fn),
      set,
    });
    expect(set.status).toBeUndefined();
    expect(creditsRes.status).toBe("ok");
    expect(Array.isArray(creditsRes.providers)).toBe(true);
    expect(creditsRes.fxRateIdr).toBeGreaterThan(0);
    // Pastikan API key tidak pernah bocor dalam respons
    const rawJson = JSON.stringify(creditsRes);
    expect(rawJson).not.toContain("sk-or-v1-");
    expect(rawJson).not.toContain("gsk_");
  });
});
