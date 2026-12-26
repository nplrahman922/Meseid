import { describe, it, expect } from "bun:test";
import { PromptEngine } from "../../../src/adapters/ai/prompts/prompt-engine";
import { modelProfilesRegistry } from "../../../src/adapters/ai/eval/model-profiles.registry";

describe("Multilingual & Free-Form Language Prompt Tests (Unit)", () => {
  const nemotronProfile = modelProfilesRegistry.getProfile("nvidia/nemotron-3.5-lightning-free");

  it("harus menyertakan direktif auto mirroring jika bahasa dikosongkan atau 'auto'", () => {
    PromptEngine.clearCache();
    const prompt = PromptEngine.compileSystemPrompt({
      persona: "admin",
      businessContext: {
        businessName: "Warung Kopi",
        responseLanguage: "auto",
      },
      modelProfile: nemotronProfile,
    });

    expect(prompt).toContain("ATURAN BAHASA BALASAN (MODE ADAPTIF / OTOMATIS):");
    expect(prompt).toContain("SAMA PERSIS dengan pesan penanya");
    expect(prompt).not.toContain("dalam Bahasa Indonesia yang ramah dan santun.");
  });

  it("harus menyertakan teks bahasa bebas jika owner mendeskripsikan bahasa kustom (misal: Bahasa Jepang)", () => {
    PromptEngine.clearCache();
    const prompt = PromptEngine.compileSystemPrompt({
      persona: "admin",
      businessContext: {
        businessName: "Tokyo Ramen",
        responseLanguage: "Bahasa Jepang sopan (Keigo)",
      },
      modelProfile: nemotronProfile,
    });

    expect(prompt).toContain("ATURAN KETAT BAHASA BALASAN (DEFINISI KHUSUS OWNER)");
    expect(prompt).toContain("Bahasa Jepang sopan (Keigo)");
    expect(prompt).toContain("DILARANG KERAS membalas pesan dalam bahasa lain");
  });

  it("harus menyertakan teks bahasa bebas jika owner mendeskripsikan gaya Jaksel campur Inggris", () => {
    PromptEngine.clearCache();
    const prompt = PromptEngine.compileSystemPrompt({
      persona: "assistant",
      businessContext: {
        businessName: "Meseid ID",
        responseLanguage: "Bahasa santai gaul campur Indo-Inggris gaya anak Jaksel",
      },
      modelProfile: nemotronProfile,
    });

    expect(prompt).toContain("ATURAN KETAT BAHASA BALASAN (DEFINISI KHUSUS OWNER)");
    expect(prompt).toContain("Bahasa santai gaul campur Indo-Inggris gaya anak Jaksel");
  });
});
