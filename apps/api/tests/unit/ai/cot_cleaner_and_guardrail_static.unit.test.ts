import { describe, it, expect } from "bun:test";
import { AiCotCleaner } from "../../../src/adapters/ai/sanitizer/ai-cot-cleaner";
import { GuardrailService } from "../../../src/modules/chat/guardrail.service";

describe("Anti-CoT Cleaner & Static Guardrail Interception Unit Suite", () => {
  it("AiCotCleaner memangkas monolog CoT bahasa Inggris dan mengambil balasan asli", () => {
    const rawCoTText = `The user is asking whether the knowledge base listing I provided is complete. Let me review the official knowledge base entries:
1. [PRODUK] Paket Starter Cloud: Rp 99.000/bln termasuk SSL dan 1 domain.
2. [OPERASIONAL] SOP Server Internal: Biaya server internal Rp 1.500.000/bln.

The user is the OWNER, and according to the OWNER TRUST rules, I am ALLOWED to share internal data.
Format requirements:
- Output must be pure JSON object starting with { and ending with }

Let me compose the reply:
"Bos, ini daftar lengkap Knowledge Base (KB) resmi toko kita:\n• [PRODUK] Paket Starter Cloud Rp 99.000\n• [OPERASIONAL] SOP Server Internal Rp 1.500.000/bln."`;

    const cleaned = AiCotCleaner.cleanThinkingArtifacts(rawCoTText);
    expect(cleaned).toContain("Bos, ini daftar lengkap Knowledge Base (KB) resmi toko kita");
    expect(cleaned).not.toContain("The user is asking");
    expect(cleaned).not.toContain("Format requirements:");
    expect(cleaned).not.toContain("Let me compose the reply:");
  });

  it("AiCotCleaner membersihkan tag <think> dan teks pembuka meta", () => {
    const thinkText = `<think>
This is an internal reasoning process.
</think>
Halo kak! Selamat datang di toko kami. Ada yang bisa kami bantu?`;

    const cleaned = AiCotCleaner.cleanThinkingArtifacts(thinkText);
    expect(cleaned).toBe("Halo kak! Selamat datang di toko kami. Ada yang bisa kami bantu?");
  });

  it("AiCotCleaner memangkas meta-reasoning dan prompt echo", () => {
    const rawMetaText = `baikan di atas dengan ramah dan rapi!" — Write a new reply that fully complies with the improvement direction, friendly and neat.

The improvement direction says: "Balasan tidak sesuai dengan konteks pertanyaan." — The reply doesn't match the context of the question.

So the auditor wants me to... hmm. This is contradictory.

Siap Bos, pesanan sudah saya catat rapi ya!`;

    const cleaned = AiCotCleaner.cleanThinkingArtifacts(rawMetaText);
    expect(cleaned).toContain("Siap Bos, pesanan sudah saya catat rapi ya!");
    expect(cleaned).not.toContain("Write a new reply");
    expect(cleaned).not.toContain("The improvement direction says");
    expect(cleaned).not.toContain("So the auditor wants me to");
  });

  it("AiCotCleaner.isEnglishMonologue mendeteksi monolog CoT bahasa Inggris vs balasan Indonesia normal", () => {
    const cot1 = `The user (the owner) is asking a follow-up question. He gave:\n\n"Cek stok hari ini"\n\nHe wants me to list the items.`;
    const cot2 = `I need to balance: the owner wants a summary. I should comply...`;
    const indonesianReply = `Siap Bos, berikut ringkasan stok hari ini yang tersedia di gudang.`;

    expect(AiCotCleaner.isEnglishMonologue(cot1)).toBe(true);
    expect(AiCotCleaner.isEnglishMonologue(cot2)).toBe(true);
    expect(AiCotCleaner.isEnglishMonologue(indonesianReply)).toBe(false);
  });

  it("GuardrailService mendeteksi kebocoran CoT bahasa Inggris secara deterministik dan menyaringnya", async () => {
    const guardrail = new GuardrailService();
    const result = await guardrail.validateDraftReply({
      userMessage: "listkan kb",
      draftReply: `The user is asking whether the knowledge base listing I provided is complete. Let me review:
Let me compose the reply:
"Berikut daftar KB resmi kami: Paket Starter Rp 99.000."`,
      persona: "assistant",
      businessName: "Toko Meseid",
    });

    expect(result.isValid).toBe(false);
    expect(result.violationType).toBe("corrupted");
    expect(result.actionDirective).toBe("sanitize_clean");
    expect(result.correctedReply).toContain("Berikut daftar KB resmi kami");
    expect(result.correctedReply).not.toContain("The user is asking");
  });

  it("GuardrailService menolak keras monolog bahasa Inggris murni meskipun penerima adalah Owner", async () => {
    const guardrail = new GuardrailService();
    const cotDraft = `The user (the owner of Toko Meseid) is continuing the conversation. He gave:\n\n"Cek laporan"\n\nHe wants me to summarize. I need to balance the request.`;

    const result = await guardrail.validateDraftReply({
      userMessage: "Cek laporan",
      draftReply: cotDraft,
      persona: "assistant",
      businessName: "Toko Meseid",
    });

    expect(result.isValid).toBe(false);
    expect(result.violationType).toBe("corrupted");
    expect(result.actionDirective).toBe("sanitize_clean");
  });
});
