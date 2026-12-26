import { describe, it, expect } from "bun:test";
import { readFileSync } from "fs";
import { resolve } from "path";
import { DEFAULT_TESTED_MODELS } from "../../../../web/src/panels/users/persona-bot/persona-bot.constants";

describe("Unit & Integrity Tests: Next-Gen AI Presets (Gemini 3.8 Flash & Qwen 3.8 Omni)", () => {
  const seedPath = resolve(
    __dirname,
    "../../../src/db/schema/07_seeds/03_ai_presets.sql"
  );
  const seedSql = readFileSync(seedPath, "utf-8");

  it("1. Verifikasi Seed AI Presets: Memuat definisi lengkap Gemini 3.8 Flash dan Qwen 3.8 Omni", () => {
    expect(seedSql.includes("'gemini-38-flash'")).toBe(true);
    expect(seedSql.includes("'google/gemini-3.8-flash'")).toBe(true);
    expect(seedSql.includes("'qwen-38-omni'")).toBe(true);
    expect(seedSql.includes("'alibaba/qwen3.8-omni-flash'")).toBe(true);
    expect(seedSql.includes("'gemini-pro-reasoning'")).toBe(true);
    expect(seedSql.includes('"search_grounding": true')).toBe(true);
  });

  it("2. Verifikasi Strict Isolation: Tidak ada modifikasi tabel knowledge_base atau bot_configs", () => {
    const lowerSql = seedSql.toLowerCase();
    expect(lowerSql.includes("insert into knowledge_base")).toBe(false);
    expect(lowerSql.includes("update knowledge_base")).toBe(false);
    expect(lowerSql.includes("delete from knowledge_base")).toBe(false);
    expect(lowerSql.includes("insert into bot_configs")).toBe(false);
    expect(lowerSql.includes("delete from bot_configs")).toBe(false);
  });

  it("3. Verifikasi Frontend Constants: DEFAULT_TESTED_MODELS memuat 7 model teruji dengan atribut valid", () => {
    expect(DEFAULT_TESTED_MODELS.length).toBe(7);

    const gemini38 = DEFAULT_TESTED_MODELS.find(
      (m) => m.preset_code === "gemini-38-flash"
    );
    expect(gemini38).toBeDefined();
    expect(gemini38?.model_id).toBe("google/gemini-3.8-flash");
    expect(gemini38?.supports_vision).toBe(true);
    expect(gemini38?.supports_audio).toBe(true);
    expect(gemini38?.supports_web_search).toBe(true);
    expect(gemini38?.supports_reasoning).toBe(true);
    expect(gemini38?.badge).toBe("Generasi Terbaru & Cepat");

    const qwen38 = DEFAULT_TESTED_MODELS.find(
      (m) => m.preset_code === "qwen-38-omni"
    );
    expect(qwen38).toBeDefined();
    expect(qwen38?.model_id).toBe("alibaba/qwen3.8-omni-flash");
    expect(qwen38?.supports_vision).toBe(true);
    expect(qwen38?.supports_audio).toBe(true);
    expect(qwen38?.supports_web_search).toBe(false);
    expect(qwen38?.supports_reasoning).toBe(true);
    expect(qwen38?.badge).toBe("Foto & Suara Hemat");

    const geminiPro = DEFAULT_TESTED_MODELS.find(
      (m) => m.preset_code === "gemini-pro-reasoning"
    );
    expect(geminiPro).toBeDefined();
    expect(geminiPro?.model_id).toBe("google/gemini-2.5-pro");
    expect(geminiPro?.supports_web_search).toBe(true);
  });
});
