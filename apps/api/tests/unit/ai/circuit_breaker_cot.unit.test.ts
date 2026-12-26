import { describe, it, expect } from "bun:test";
import { AiCotCleaner } from "../../../src/adapters/ai/sanitizer/ai-cot-cleaner";
import { JsonParser } from "../../../src/adapters/ai/parser/json-parser";
import { CircuitBreakerEvaluator } from "../../../src/modules/chat/circuit-breaker.evaluator";
import { guardrailService } from "../../../src/modules/chat/guardrail.service";
import { sanitizeFinanceHallucinationReply } from "../../../src/modules/finance/mcp/finance-reply-sanitizer";

describe("Circuit Breaker & Anti-CoT Protection Tests", () => {
  const sampleLeakedCot = `EnBee Assistance:
2.  Identify Persona/Role: I am "Asisten EnBee", the personal assistant for the business owner "PEMILIK USAHA" of "Meseid ID". The owner explicitly instructed me to address them as "Raja Sang Maharaja" (override default), but also there are rules about language and greetings.
3.  Check Hierarchy & Rules:

• Priority 1: Sapaan & Personalisasi Kustom. Owner said: "Pemilik Meseid ID eksplisit meminta dibangun sebagai 'Bang', mengoverride sebutan default 'Raja Sang Maharaja'". Wait, let me re-read carefully.
• Actually, the prompt says: "Pemilik Meseid ID eksplisit meminta dibangun sebagai 'Bang', mengoverride sebutan default 'Raja Sang Maharaja'". But then later: "Aturan Khusus: Wajib panggil pemilik dengan sapaan hormat 'Raja Sang Maharaja' secara konsisten dalam setiap balasan".
• There's a conflict or maybe two different parts. Let me re-read the whole prompt carefully.
• In "HIERARCHI PRIORITAS & PENYELARASAN GAYLE": Point 1 says: "Wajib mematuhi instruksi sapaan atau panggilan khusus yang ditentukan pemilik usaha pada "INSTRUKSI GAYA KOMUNIKASI USAHA" di bawah".
• This is tricky. I need to decide. Usually, in these prompts, the "INSTRUKSI GAYA KOMUNIKASI USAHA" section is the formal instruction, and "KONTEKS MEMORI" provides context.
• Given the hierarchy: Point 1 says "Aturan khusus dan gaya bicara yang ditentukan pemilik usaha pada instruksi di bawah MEMILIKI PRIORITAS UTAMA (meng-override gaya default)."
• I think the safest is to use "Raja Sang Maharaja" as per the "Aturan Khusus" section.`;

  it("1. AiCotCleaner.isEnglishMonologue mendeteksi bocoran CoT bahasa Inggris", () => {
    const isMonologue = AiCotCleaner.isEnglishMonologue(sampleLeakedCot);
    expect(isMonologue).toBe(true);
  });

  it("2. Word-Count / CoT Circuit Breaker langsung memotong monolog > 100 kata saat sapaan singkat", async () => {
    const result = await guardrailService.validateDraftReply({
      userMessage: "Halo kak",
      draftReply: sampleLeakedCot,
      persona: "assistant",
      businessName: "Meseid ID",
      customPersonaPrompt: 'Wajib panggil pemilik dengan sapaan hormat "Raja Sang Maharaja" secara konsisten dalam setiap balasan',
    });

    expect(result.isValid).toBe(false);
    expect(result.violationType).toBe("corrupted");
    expect(result.actionDirective).toBe("sanitize_clean");
    expect(result.judgeModel).toBe("circuit-breaker-engine");
    expect(result.correctedReply).toContain("Raja Sang Maharaja");
    expect(result.correctedReply).not.toContain("EnBee Assistance");
    expect(result.correctedReply).not.toContain("Identify Persona");
  });

  it("3. Tidak memicu false-positive pada permintaan laporan keuangan atau rekap pembukuan yang panjang", async () => {
    const longReport = `Berikut adalah rekapitulasi pembukuan operasional Meseid ID:
1. Pemasukan Penjualan: Rp 15.450.000 (32 transaksi)
2. Beban Pokok Penjualan (HPP): Rp 8.200.000
3. Biaya Operasional (Listrik, Kuota, Hosting): Rp 1.500.000
4. Laba Bersih Sementara: Rp 5.750.000 (Margin 37.2%)
Catatan: Semua pencatatan sudah diverifikasi dengan mutasi bank terbaru.`;

    const words = longReport.split(/\s+/).filter(Boolean).length;
    expect(words).toBeGreaterThan(30);

    const isMonologue = AiCotCleaner.isEnglishMonologue(longReport);
    expect(isMonologue).toBe(false);
  });

  it("4. Model dengan supportsWebSearch=true dibebaskan dari batas kata (lolos meski > 100 kata / > 700 karakter jika <= 3000 karakter)", () => {
    const webSearchReply = Array.from({ length: 160 }, (_, idx) => `ringkasan-${idx}`).join(" ");
    expect(webSearchReply.length).toBeGreaterThan(1100);
    expect(webSearchReply.length).toBeLessThan(3000);

    const cb = CircuitBreakerEvaluator.evaluate({
      userMessage: "oke tolong beritahukan aku issue terbaru tentang wakil presiden gibran",
      draftReply: webSearchReply,
      persona: "assistant",
      supportsWebSearch: true,
    });

    expect(cb).toBeNull();
  });

  it("5. Model dengan supportsWebSearch=true tetap dicegat jika panjang draf > 3000 karakter", async () => {
    const over3000Reply = "berita ".repeat(450).trim();
    expect(over3000Reply.length).toBeGreaterThan(3000);

    const result = await guardrailService.validateDraftReply({
      userMessage: "tolong carikan rangkuman berita terbaru hari ini",
      draftReply: over3000Reply,
      persona: "assistant",
      supportsWebSearch: true,
      customPersonaPrompt: 'Wajib panggil pemilik dengan sapaan hormat "Tuan Muda" secara konsisten',
    });

    expect(result.isValid).toBe(false);
    expect(result.judgeModel).toBe("circuit-breaker-engine");
    expect(result.correctedReply).toContain("Tuan Muda");
  });

  it("6. Model non-web-search (supportsWebSearch=false) batas panjang karakter dinaikkan ke 3000 (tidak lagi terblokir di 1100)", () => {
    // 145 kata, masing-masing 10 char -> total ~1594 karakter (> 1100 dan <= 3000) dengan query > 12 kata (<= 180 kata)
    const mediumReply = Array.from({ length: 145 }, (_, idx) => `informasi${String(idx).padStart(2, "0")}`).join(" ");
    expect(mediumReply.length).toBeGreaterThan(1100);
    expect(mediumReply.length).toBeLessThan(3000);

    const cb = CircuitBreakerEvaluator.evaluate({
      userMessage: "Tolong jelaskan secara lengkap bagaimana proses kerja sistem otomatisasi toko milik kita saat ini ya",
      draftReply: mediumReply,
      persona: "assistant",
      supportsWebSearch: false,
    });

    expect(cb).toBeNull();
  });

  it("7. Kebocoran markup <｜DSML｜function_calls> dan bullet 'User wants to' dari Nemotron disaring deterministik ke balasan aman", () => {
    const leakedDsml = `<｜DSML｜function_calls>\n[\n  {"name": "finance_query_report", "arguments": {"reportType": "kas"}}\n]`;
    expect(AiCotCleaner.isEnglishMonologue(leakedDsml)).toBe(true);
    expect(AiCotCleaner.cleanThinkingArtifacts(leakedDsml)).toBe("");
    expect(JsonParser.sanitizeRawAiReply(leakedDsml)).toBe("Halo! Ada yang bisa kami bantu?");

    const leakedBullet = `- User wants to export a financial report for November 2026 to PDF.`;
    expect(AiCotCleaner.isEnglishMonologue(leakedBullet)).toBe(true);
    expect(JsonParser.sanitizeRawAiReply(leakedBullet)).toBe("Halo! Ada yang bisa kami bantu?");
  });

  it("8. sanitizeFinanceHallucinationReply memblokir klaim palsu 'transaksi berhasil dicatat' di mode admin atau non-owner tanpa eksekusi backend", () => {
    const fakeAdminSave = sanitizeFinanceHallucinationReply({
      replyText: "✅ *Transaksi Berhasil Dicatat!* Pemasukan kas Rp 50.000 telah disimpan.",
      executedByBackend: false,
      persona: "admin",
      isVerifiedOwner: false,
      blockFakeSaveClaims: true,
    });
    expect(fakeAdminSave.sanitized).toBe(true);
    expect(fakeAdminSave.replyText).toContain("belum ada transaksi yang tercatat ke pembukuan");
    expect(fakeAdminSave.replyText).toContain("mode Asisten");

    const safeProductInfo = sanitizeFinanceHallucinationReply({
      replyText: "Halo kak! Paket Pro tersedia dengan harga Rp 99.000 per bulan.",
      executedByBackend: false,
      persona: "admin",
      isVerifiedOwner: false,
      blockFakeSaveClaims: true,
    });
    expect(safeProductInfo.sanitized).toBe(false);
  });
});
