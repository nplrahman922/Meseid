import { describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { CircuitBreakerEvaluator } from "../../src/modules/chat/circuit-breaker.evaluator";
import { CustomerScopeChecker } from "../../src/modules/chat/customer-scope.checker";
import { PromptEngine } from "../../src/adapters/ai/prompts/prompt-engine";
import {
  extractKbMediaIdsFromOutput,
  stripLeakedKbMediaMarkers,
} from "../../src/adapters/ai/extractor/kb-media-id.extractor";
import { modelProfilesRegistry } from "../../src/adapters/ai/eval/model-profiles.registry";

describe("Multi-Tenant Hygiene, Circuit Breaker Anti-False-Positive & KB Media Prompt", () => {
  it("1. Circuit Breaker tidak memotong jawaban katalog/harga valid (>100 kata / >700 char) meski pertanyaan pendek", () => {
    const validCatalogReply = [
      "Berikut daftar paket layanan resmi Kedai Kopi Nusantara untuk pelanggan:",
      "• Paket Ngopi Hemat: Rp 14.000/cup (Es Kopi Susu Gula Aren / Americano, tersedia setiap hari di cabang Pasar Andir).",
      "• Paket Meeting Kantor 10 Cup: Rp 180.000 (gratis ongkir radius 5 km, pilihan 3 rasa favorit beserta cup sleeve dan sedotan ramah lingkungan).",
      "• Paket Event & Seminar 50 Cup: Rp 850.000 (termasuk barista on-site selama 3 jam, bebas pilih menu kopi dan non-kopi seperti matcha serta cokelat).",
      "• Paket Langganan Mingguan UMKM: Rp 95.000/minggu (5 gelas kopi pilihan yang bisa ditukar kapan saja pada jam operasional 08:00 - 21:00 WIB).",
      "• Add-on Snack Box: Rp 15.000/kotak berisi croissant hangat atau pisang goreng keju buatan dapur sendiri.",
      "Silakan beri tahu paket mana yang paling sesuai dengan kebutuhan acara atau pesanan harian Anda ya Kak, nanti langsung kami bantu proses!"
    ].join("\n");

    const words = validCatalogReply.split(/\s+/).filter(Boolean).length;
    expect(words).toBeGreaterThan(100);
    expect(validCatalogReply.length).toBeGreaterThan(700);
    expect(validCatalogReply.length).toBeLessThan(3000);

    // Mode pelanggan (admin) non-web-search
    const adminEval = CircuitBreakerEvaluator.evaluate({
      userMessage: "oke harga dan barang serta paket apa saja yang dijual ?",
      draftReply: validCatalogReply,
      persona: "admin",
      botName: "KopiBot Admin",
      businessName: "Kedai Kopi Nusantara",
      supportsWebSearch: false,
    });
    expect(adminEval).toBeNull();

    // Mode owner (assistant) non-web-search pertanyaan pendek ("katalog", "harga dolar")
    const assistantEval = CircuitBreakerEvaluator.evaluate({
      userMessage: "Oke coba kasih aku katalog harga?",
      draftReply: validCatalogReply,
      persona: "assistant",
      botName: "KopiBot Asisten",
      businessName: "Kedai Kopi Nusantara",
      supportsWebSearch: false,
    });
    expect(assistantEval).toBeNull();
  });

  it("2. Fallback Circuit Breaker memakai botName tenant baru dan tidak pernah hardcode 'EnBee'", () => {
    const leaked = `Let me review the prompt rules carefully.\n1. Analyze User Input: User wants catalog.\n2. Identify Persona/Role: Assistant for Kedai Kopi Nusantara.`;
    const res = CircuitBreakerEvaluator.evaluate({
      userMessage: "Halo",
      draftReply: leaked,
      persona: "assistant",
      botName: "KopiBot Asisten",
      businessName: "Kedai Kopi Nusantara",
      customPersonaPrompt: 'Aturan Khusus: Panggil pemilik dengan sebutan "Bu Sari".',
    });

    expect(res).not.toBeNull();
    expect(res!.result.correctedReply).toContain("Bu Sari");
    expect(res!.result.correctedReply).toContain("KopiBot Asisten");
    expect(res!.result.correctedReply).not.toContain("EnBee");
  });

  it("3. CustomerScopeChecker tidak memblokir tenant bidang IT/website/software", () => {
    const res = CustomerScopeChecker.check(
      {
        userMessage: "Kak bisa kasih contoh script integrasi webhook website kita?",
        draftReply: "Tentu Kak, layanan pembuatan website kami mendukung integrasi webhook REST API.",
        persona: "admin",
        businessName: "Studio Web Nusantara",
        knowledgeBaseContext: "Layanan: Pembuatan Website UMKM & Integrasi API Webhook.",
      },
      "openai/gpt-4o-mini"
    );
    expect(res).toBeNull();
  });

  it("4. PromptEngine menempatkan panduan kb_media_ids berdekatan dengan skema JSON & bebas bias tenant lama", () => {
    PromptEngine.clearCache();
    const profile = modelProfilesRegistry.getProfile("google/gemini-2.5-flash");

    const assistantPrompt = PromptEngine.compileSystemPrompt({
      persona: "assistant",
      modelProfile: profile,
      businessContext: {
        businessName: "Studio Yoga Harmoni",
        businessType: "jasa",
        botName: "Harmoni Assistant",
        ownerSalutation: "Coach Dina",
        hasKbMedia: true,
        knowledgeBaseContext:
          "• [PAKET] Paket Kelas Yoga [KB_MEDIA_ID: 11111111-2222-3333-4444-555555555555 | Foto: 1 file (poster.jpg)]: Rp 250.000/bulan.",
      },
    });

    expect(assistantPrompt).toContain('"kb_media_ids": []');
    expect(assistantPrompt).toContain("LAMPIRAN FOTO KNOWLEDGE BASE");
    expect(assistantPrompt).not.toContain("Tuan Muda");
    expect(assistantPrompt).not.toContain("Nasi Ayam Geprek");

    const schemaIdx = assistantPrompt.indexOf("INSTRUKSI FORMAT OUTPUT RESMI");
    const mediaGuideIdx = assistantPrompt.indexOf("LAMPIRAN FOTO KNOWLEDGE BASE");
    expect(schemaIdx).toBeGreaterThan(-1);
    expect(mediaGuideIdx).toBeGreaterThan(schemaIdx);

    const adminPrompt = PromptEngine.compileSystemPrompt({
      persona: "admin",
      modelProfile: profile,
      businessContext: {
        businessName: "Studio Yoga Harmoni",
        businessType: "jasa",
        botName: "Admin Harmoni",
        hasKbMedia: true,
      },
    });
    expect(adminPrompt).toContain('"kb_media_ids": []');
    expect(adminPrompt).toContain("LAMPIRAN FOTO KNOWLEDGE BASE");
  });

  it("5. extractKbMediaIdsFromOutput & stripLeakedKbMediaMarkers bekerja pada JSON penuh maupun fallback parsial", () => {
    const uuid = "67ce389d-aa71-44c2-a1db-7a217ded5e21";
    expect(extractKbMediaIdsFromOutput({ kb_media_ids: [uuid, uuid] })).toEqual([uuid]);
    expect(
      extractKbMediaIdsFromOutput(
        null,
        `{"reply": "Berikut paket Pro kami...", "kb_media_ids": ["${uuid}"]`
      )
    ).toEqual([uuid]);

    const cleaned = stripLeakedKbMediaMarkers(
      `Berikut katalog kami [KB_MEDIA_ID: ${uuid} | Foto: 1 file] (seperti KB_MEDIA_ID untuk poster harga).`
    );
    expect(cleaned).not.toContain("KB_MEDIA_ID");
    expect(cleaned).not.toContain(uuid);
  });

  it("6. Migrasi 056_enable_qwen_web_search.sql & batas baris AGENTS.md (< 400)", () => {
    const mig = path.resolve(__dirname, "../../src/db/migrations/056_enable_qwen_web_search.sql");
    expect(fs.existsSync(mig)).toBe(true);
    const sql = fs.readFileSync(mig, "utf8");
    expect(sql).toContain("qwen-38-omni");
    expect(sql).toContain("supports_web_search = true");
    expect(sql).toContain("search_grounding");

    const filesToCheck = [
      "../../src/modules/chat/circuit-breaker.evaluator.ts",
      "../../src/modules/chat/guardrail.service.ts",
      "../../src/modules/chat/pipeline/discussion-orchestrator.ts",
      "../../src/modules/chat/customer-scope.checker.ts",
      "../../src/adapters/ai/sanitizer/ai-cot-cleaner.ts",
      "../../src/adapters/ai/extractor/chat-extractor.ts",
      "../../src/adapters/ai/extractor/kb-media-id.extractor.ts",
      "../../src/adapters/ai/prompts/prompt-engine.ts",
      "../../src/config/env.ts",
    ];
    for (const rel of filesToCheck) {
      const count = fs.readFileSync(path.resolve(__dirname, rel), "utf8").split("\n").length;
      expect(count).toBeLessThanOrEqual(400);
    }
  });
});
