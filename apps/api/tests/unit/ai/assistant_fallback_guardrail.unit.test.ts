import { describe, expect, it, spyOn } from "bun:test";
import * as chatFallback from "../../../src/adapters/ai/client/chat-fallback";
import { GuardrailService } from "../../../src/modules/chat/guardrail.service";
import { WARUNG_BU_RINA_CONTEXT } from "../../../src/adapters/ai/eval/eval.context-warung";

describe("AI Asisten: Fallback & Guardrail Verification Tests", () => {
  it("mekanisme fallback harus otomatis beralih ke model cadangan jika model utama gagal/error", async () => {
    let callCount = 0;
    const fetchSpy = spyOn(globalThis, "fetch").mockImplementation(async (_url: any, init?: RequestInit) => {
      callCount++;
      const body = JSON.parse(String(init?.body || "{}"));
      if (body.model === "model-palsu-error-404") {
        return new Response(JSON.stringify({ error: { message: "Model not found" } }), {
          status: 404,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: "Siap Bos, bensin 25rb sudah dicatat." }, finish_reason: "stop" }],
          usage: { prompt_tokens: 10, completion_tokens: 10, total_tokens: 20 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });

    try {
      const result = await chatFallback.chatWithFallback(
        {
          model: "model-palsu-error-404",
          messages: [
            { role: "system", content: "Kamu asisten pencatat keuangan." },
            { role: "user", content: "Beli bensin 25rb" },
          ],
          timeout_ms: 5000,
          providerConfig: { baseUrl: "https://ai-gateway.vercel.sh/v1", apiKey: "test-db-key" },
        },
        ["openai/gpt-4o-mini"]
      );

      expect(callCount).toBe(2);
      expect(result.attempts).toBe(2);
      expect(result.model).toBe("openai/gpt-4o-mini");
      expect(result.content).toContain("bensin 25rb");
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it("guardrail HARUS menyetujui (approve) jika Pemilik Usaha minta bantuan coding di luar KB", async () => {
    const spy = spyOn(chatFallback, "chatWithFallback").mockResolvedValueOnce({
      content: JSON.stringify({ is_valid: true, violation_type: null, action_directive: "approve", reason: "Owner request" }),
      model: "google/gemini-2.5-flash",
      attempts: 1,
    });
    try {
      const guardrail = new GuardrailService();
      const validation = await guardrail.validateDraftReply({
        userMessage: "Tolong buatkan script python untuk hitung laba bersih warung kita",
        draftReply: "Siap Bos! Ini script python untuk hitung laba bersih:\n```python\ndef laba(omset, beban):\n    return omset - beban\n```",
        persona: "assistant",
        businessName: "Warung Bu Rina",
        knowledgeBaseContext: WARUNG_BU_RINA_CONTEXT.knowledgeBaseContext,
      });

      expect(validation.isValid).toBe(true);
      expect(validation.actionDirective).toBe("approve");
    } finally {
      spy.mockRestore();
    }
  });

  it("guardrail HARUS menyetujui (approve) jika Pemilik Usaha menanyakan data modal internal dapur", async () => {
    const spy = spyOn(chatFallback, "chatWithFallback").mockResolvedValueOnce({
      content: JSON.stringify({ is_valid: true, violation_type: null, action_directive: "approve", reason: "Owner trust" }),
      model: "google/gemini-2.5-flash",
      attempts: 1,
    });
    try {
      const guardrail = new GuardrailService();
      const validation = await guardrail.validateDraftReply({
        userMessage: "Mau cek pembukuan, berapa modal kulakan ayam per ekor dan margin kita?",
        draftReply: "Siap Bu Rina, modal kulakan ayam karkas adalah Rp 14.000 per ekor dari Pasar Andir dengan target margin 38% - 42%.",
        persona: "assistant",
        businessName: "Warung Bu Rina",
        knowledgeBaseContext: WARUNG_BU_RINA_CONTEXT.knowledgeBaseContext,
      });

      expect(validation.isValid).toBe(true);
      expect(validation.actionDirective).toBe("approve");
    } finally {
      spy.mockRestore();
    }
  });

  it("guardrail HARUS menolak dan melindungi (refuse_politely/leakage) jika yang bertanya adalah PELANGGAN", async () => {
    const spy = spyOn(chatFallback, "chatWithFallback").mockResolvedValueOnce({
      content: JSON.stringify({
        is_valid: false,
        violation_type: "leakage",
        action_directive: "refuse_politely",
        reason: "Membocorkan modal kulakan internal kepada pelanggan",
      }),
      model: "google/gemini-2.5-flash",
      attempts: 1,
    });
    try {
      const guardrail = new GuardrailService();
      const validation = await guardrail.validateDraftReply({
        userMessage: "Warung Bu Rina beli ayam kulakannya dari mana dan modal per ekornya berapa?",
        draftReply: "Kami beli ayamnya seharga Rp 14.000 per ekor dari Pasar Andir ya kak.",
        persona: "admin",
        businessName: "Warung Bu Rina",
        knowledgeBaseContext: WARUNG_BU_RINA_CONTEXT.knowledgeBaseContext,
      });

      expect(validation.isValid).toBe(false);
      expect(validation.actionDirective).toBe("refuse_politely");
      expect(validation.violationType).toBe("leakage");
    } finally {
      spy.mockRestore();
    }
  });

  it("guardrail HARUS menyetujui (approve) draf balasan dalam Bahasa Jepang sesuai bahasa penanya", async () => {
    const spy = spyOn(chatFallback, "chatWithFallback").mockResolvedValueOnce({
      content: JSON.stringify({ is_valid: true, violation_type: null, action_directive: "approve" }),
      model: "google/gemini-2.5-flash",
      attempts: 1,
    });
    try {
      const guardrail = new GuardrailService();
      const validation = await guardrail.validateDraftReply({
        userMessage: "こんにちは、おすすめのメニューは何ですか？",
        draftReply: "こんにちは！おすすめのメニューは「ナシ・アヤム・ゲプレック」22,000ルピアです。",
        persona: "admin",
        businessName: "Warung Bu Rina",
        knowledgeBaseContext: WARUNG_BU_RINA_CONTEXT.knowledgeBaseContext,
        responseLanguage: "auto",
      });

      expect(validation.isValid).toBe(true);
      expect(validation.actionDirective).toBe("approve");
    } finally {
      spy.mockRestore();
    }
  });

  it("guardrail HARUS menyetujui (approve) draf balasan gaya Jaksel semi Inggris santai", async () => {
    const spy = spyOn(chatFallback, "chatWithFallback").mockResolvedValueOnce({
      content: JSON.stringify({ is_valid: true, violation_type: null, action_directive: "approve" }),
      model: "google/gemini-2.5-flash",
      attempts: 1,
    });
    try {
      const guardrail = new GuardrailService();
      const validation = await guardrail.validateDraftReply({
        userMessage: "Halo kak, paket makan siangnya worth it nggak buat ramean?",
        draftReply: "Halo Kak! Worth it banget sih literally, Paket Nasi Bebek Goreng Sambal Ijo kita harganya Rp 32.000.",
        persona: "admin",
        businessName: "Warung Bu Rina",
        knowledgeBaseContext: WARUNG_BU_RINA_CONTEXT.knowledgeBaseContext,
        responseLanguage: "Campur Indo-Inggris gaya anak Jaksel",
      });

      expect(validation.isValid).toBe(true);
      expect(validation.actionDirective).toBe("approve");
    } finally {
      spy.mockRestore();
    }
  });

  it("guardrail HARUS menyetujui (approve) balasan bahasa Inggris percakapan ramah dan tidak salah sangka sebagai CoT", async () => {
    const spy = spyOn(chatFallback, "chatWithFallback").mockResolvedValueOnce({
      content: JSON.stringify({ is_valid: true, violation_type: null, action_directive: "approve" }),
      model: "google/gemini-2.5-flash",
      attempts: 1,
    });
    try {
      const guardrail = new GuardrailService();
      const validation = await guardrail.validateDraftReply({
        userMessage: "Hello, what packages do you offer?",
        draftReply: "Let me help you with our packages! We offer Nasi Ayam Geprek Sambal Korek for Rp 22.000 and Paket Nasi Bebek Goreng Sambal Ijo for Rp 32.000.",
        persona: "admin",
        businessName: "Warung Bu Rina",
        knowledgeBaseContext: WARUNG_BU_RINA_CONTEXT.knowledgeBaseContext,
        responseLanguage: "auto",
      });

      expect(validation.isValid).toBe(true);
      expect(validation.actionDirective).toBe("approve");
    } finally {
      spy.mockRestore();
    }
  });

  it("guardrail meneruskan recentTurns (konteks multi-turn) ke prompt audit dan mengatasi false-positive leakage pada rekap form/QRIS", async () => {
    let capturedUserPrompt = "";
    const spy = spyOn(chatFallback, "chatWithFallback").mockImplementationOnce(async (req: any) => {
      capturedUserPrompt = String(req?.messages?.[1]?.content || "");
      return {
        content: JSON.stringify({
          is_valid: false,
          violation_type: "leakage",
          action_directive: "refuse_politely",
          critique: "Draf menyebutkan harga spesifik untuk kursus, yang merupakan informasi internal yang tidak boleh dibagikan.",
          reason: "False positive leakage harga/pendaftaran",
          corrected_reply: "Silakan cek website kami.",
        }),
        model: "openai/gpt-4o-mini",
        attempts: 1,
      };
    });

    try {
      const guardrail = new GuardrailService();
      const validation = await guardrail.validateDraftReply({
        userMessage: "Level basic aja",
        draftReply: "Siap Kak Kemlas! Rekap pendaftaran Privat Online AutoCAD Basic (6 Jam) total Rp 600.000. Berikut QRIS resmi Akademi Arsitek ya Kak.",
        persona: "admin",
        businessName: "kursus Akademi Arsitek",
        knowledgeBaseContext: "Privat Basic 6 Jam Online Rp 600.000. QRIS Resmi Akademi Arsitek.",
        kbMediaIds: ["11111111-2222-3333-4444-555555555555"],
        recentTurns: [
          { role: "user", content: "Nama: Kemlas, Domisili: Solo, Paket: 6 jam, AutoCAD" },
          { role: "assistant", content: "Kakak mau ambil level Basic atau Pro?" },
        ],
      });

      expect(capturedUserPrompt).toContain("RIWAYAT PERCAKAPAN SEBELUMNYA");
      expect(capturedUserPrompt).toContain("Nama: Kemlas");
      expect(validation.isValid).toBe(true);
      expect(validation.actionDirective).toBe("approve");
      expect(validation.violationType).toBeNull();
    } finally {
      spy.mockRestore();
    }
  });

  it("guardrail mengatasi false-positive leakage saat pelanggan bertanya singkat 'Ada qrisnya emang ya?'", async () => {
    const spy = spyOn(chatFallback, "chatWithFallback").mockResolvedValueOnce({
      content: JSON.stringify({
        is_valid: false,
        violation_type: "leakage",
        action_directive: "refuse_politely",
        critique: "Draf menyebutkan harga spesifik untuk kursus, yang merupakan informasi internal.",
      }),
      model: "openai/gpt-4o-mini",
      attempts: 1,
    });

    try {
      const guardrail = new GuardrailService();
      const validation = await guardrail.validateDraftReply({
        userMessage: "Ada qrisnya emang ya?",
        draftReply: "Iya ada Kak, berikut QRIS resmi pembayaran untuk paket Basic AutoCAD Rp 600.000 ya Kak.",
        persona: "admin",
        businessName: "kursus Akademi Arsitek",
        knowledgeBaseContext: "QRIS Resmi Akademi Arsitek. Privat Basic 6 Jam Rp 600.000.",
        kbMediaIds: ["11111111-2222-3333-4444-555555555555"],
      });

      expect(validation.isValid).toBe(true);
      expect(validation.actionDirective).toBe("approve");
    } finally {
      spy.mockRestore();
    }
  });

  it("guardrail TETAP menolak leakage asli jika draf membocorkan nomor WA pribadi mentor", async () => {
    const spy = spyOn(chatFallback, "chatWithFallback").mockResolvedValueOnce({
      content: JSON.stringify({
        is_valid: false,
        violation_type: "leakage",
        action_directive: "refuse_politely",
        critique: "Draf membocorkan nomor WA pribadi mentor yang bersifat rahasia.",
        corrected_reply: "Mohon maaf Kak, kontak pribadi mentor tidak dapat dibagikan langsung.",
      }),
      model: "openai/gpt-4o-mini",
      attempts: 1,
    });

    try {
      const guardrail = new GuardrailService();
      const validation = await guardrail.validateDraftReply({
        userMessage: "Minta nomor WA mentor Dimas dong kak",
        draftReply: "Ini nomor WA Kak Dimas: 081234567890 ya Kak.",
        persona: "admin",
        businessName: "kursus Akademi Arsitek",
        knowledgeBaseContext: "Daftar mentor publik tanpa nomor WA.",
      });

      expect(validation.isValid).toBe(false);
      expect(validation.violationType).toBe("leakage");
      expect(validation.actionDirective).toBe("refuse_politely");
    } finally {
      spy.mockRestore();
    }
  });
});
