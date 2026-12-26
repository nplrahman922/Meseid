import { describe, it, expect, beforeEach } from "bun:test";
import { PromptEngine } from "../../../src/adapters/ai/prompts/prompt-engine";
import { modelProfilesRegistry } from "../../../src/adapters/ai/eval/model-profiles.registry";
import { submitOnboardingController } from "../../../src/modules/owner/onboarding/controllers/submit-onboarding.controller";

describe("Dynamic Owner Timezone Support (WIB / WITA / WIT / Global)", () => {
  beforeEach(() => {
    PromptEngine.clearCache();
  });

  it("PromptEngine menyuntikkan label WITA (+08:00) dan Asia/Makassar untuk owner WITA", () => {
    const geminiProfile = modelProfilesRegistry.getProfile("google/gemini-2.5-flash");
    const prompt = PromptEngine.compileSystemPrompt({
      persona: "assistant",
      businessContext: {
        businessName: "Meseid ID",
        businessType: "jasa",
        botName: "EnBee Assistant",
        timezone: "Asia/Makassar",
      },
      modelProfile: geminiProfile,
    });

    expect(prompt).toContain("WAKTU SISTEM SAAT INI (WITA)");
    expect(prompt).toContain("(Asia/Makassar, UTC+08:00)");
    expect(prompt).toContain("offset WITA (+08:00)");
    expect(prompt).not.toContain("WAKTU SISTEM SAAT INI (WIB)");
    expect(prompt).not.toContain("offset WIB (+07:00)");
  });

  it("PromptEngine menyuntikkan label WIT (+09:00) dan zona internasional America/New_York", () => {
    const geminiProfile = modelProfilesRegistry.getProfile("google/gemini-2.5-flash");

    const witPrompt = PromptEngine.compileSystemPrompt({
      persona: "admin",
      businessContext: {
        businessName: "Toko Papua",
        timezone: "Asia/Jayapura",
      },
      modelProfile: geminiProfile,
    });
    expect(witPrompt).toContain("WAKTU SISTEM SAAT INI (WIT)");
    expect(witPrompt).toContain("UTC+09:00");
    expect(witPrompt).toContain("offset WIT (+09:00)");

    const nyPrompt = PromptEngine.compileSystemPrompt({
      persona: "assistant",
      businessContext: {
        businessName: "NYC Bakery",
        timezone: "America/New_York",
      },
      modelProfile: geminiProfile,
    });
    expect(nyPrompt).toContain("WAKTU SISTEM SAAT INI (America/New_York)");
    expect(nyPrompt).toMatch(/UTC-0[45]:00/);
    expect(nyPrompt).toMatch(/offset America\/New_York \(-0[45]:00\)/);
  });

  it("submitOnboardingController menolak timezone tidak valid dan menyimpan timezone valid", async () => {
    const setInvalid: { status?: number | string } = {};
    const invalidRes: any = await submitOnboardingController({
      body: {
        businessName: "Bisnis Borneo",
        businessType: "jasa",
        timezone: "Not/A_Timezone",
      },
      owner: { id: "11111111-1111-1111-1111-111111111111" },
      runOwnerTx: async () => ({} as any),
      set: setInvalid,
    });
    expect(setInvalid.status).toBe(400);
    expect(invalidRes.message).toContain("Timezone tidak valid");

    const queries: string[] = [];
    const mockTx: any = (strings: TemplateStringsArray) => {
      queries.push(strings.join(" "));
      return Promise.resolve([{ id: "11111111-1111-1111-1111-111111111111", business_name: "Bisnis Borneo", business_type: "jasa" }]);
    };

    const setValid: { status?: number | string } = {};
    const validRes: any = await submitOnboardingController({
      body: {
        businessName: "Bisnis Borneo",
        businessType: "jasa",
        timezone: "Asia/Makassar",
      },
      owner: { id: "11111111-1111-1111-1111-111111111111" },
      runOwnerTx: async (fn) => fn(mockTx),
      set: setValid,
    });

    expect(validRes.status).toBe("ok");
    expect(queries[0]).toContain("timezone = COALESCE");
  });
});
