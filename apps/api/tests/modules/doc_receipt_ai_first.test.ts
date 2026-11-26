import { describe, expect, it } from "bun:test";
import { FINANCE_MCP_TOOL_DEFINITIONS } from "../../src/modules/finance/mcp/finance-mcp.types";
import { buildCanonicalSnapshot } from "../../src/modules/documents/general/doc-templates.registry";
import { detectFinanceSkillTopics } from "../../src/modules/finance/skills/skill-injector";
import {
  FinanceChatOrchestrator,
  formatMcpExecutionErrorReply,
} from "../../src/modules/chat/pipeline/finance-chat.orchestrator";
import { extractChatResponse } from "../../src/adapters/ai/extractor/chat-extractor";

describe("Kwitansi / Dokumen Umum AI-First & Schema Fixes", () => {
  it("1. doc_create_from_template & doc_patch_or_revert memiliki skema fields terstruktur lengkap", () => {
    const createTool = FINANCE_MCP_TOOL_DEFINITIONS.find((t) => t.function.name === "doc_create_from_template") as any;
    const patchTool = FINANCE_MCP_TOOL_DEFINITIONS.find((t) => t.function.name === "doc_patch_or_revert") as any;

    expect(createTool?.function?.parameters?.properties?.fields?.properties?.recipient?.properties?.name).toBeDefined();
    expect(createTool?.function?.parameters?.properties?.fields?.properties?.items?.items?.properties?.unitPrice).toBeDefined();
    expect(createTool?.function?.parameters?.properties?.fields?.properties?.paymentMethod).toBeDefined();
    expect(patchTool?.function?.parameters?.properties?.fields?.properties?.recipient?.properties?.name).toBeDefined();
  });

  it("2. buildCanonicalSnapshot menormalkan alias pembayar/klien, tanggal pembayaran, dan rincian layanan tunggal", () => {
    const snap = buildCanonicalSnapshot(
      "receipt",
      {
        payerName: "Kink Abdul Hamid",
        serviceName: "Jastip Makanan",
        amount: 200000,
        paymentMethod: "Transfer",
        paymentDate: "2026-11-21",
      },
      "Meseid ID"
    );

    expect(snap.templateKey).toBe("receipt");
    expect(snap.recipient.name).toBe("Kink Abdul Hamid");
    expect(snap.items).toEqual([{ name: "Jastip Makanan", qty: 1, unitPrice: 200000, total: 200000 }]);
    expect(snap.totalAmount).toBe(200000);
    expect(snap.issueDate).toBe("2026-11-21");
    expect(snap.paymentMethod).toBe("Transfer");
    expect(snap.paymentStatus).toBe("paid");
  });

  it("3. buildCanonicalSnapshot merangkum seluruh field wajib yang masih kosong dalam satu pesan", () => {
    expect(() => buildCanonicalSnapshot("receipt", {}, "Meseid ID")).toThrow(
      /Nama Pembayar \/ Penerima.*Rincian Layanan \/ Barang & Nominal/
    );
  });

  it("4. detectFinanceSkillTopics menjaga TC-MCP-54 sekaligus aktif menyuntikkan skill-05 saat konteks dokumen berlanjut", () => {
    const greeting = detectFinanceSkillTopics({ userMessage: "Halo bot, selamat pagi!" });
    expect(greeting.shouldInject).toBe(false);

    const followUp = detectFinanceSkillTopics({
      userMessage: "Nama penerima : Bhisma",
      hasRecentDocContext: true,
    });
    expect(followUp.shouldInject).toBe(true);
    expect(followUp.selectedSkills).toContain("skill-05-dokumen-umum.md");
  });

  it("5. Error tool doc_* menampilkan prefix & hint Dokumen (bukan 'Transaksi belum dapat dicatat otomatis')", async () => {
    const docErrMsg = formatMcpExecutionErrorReply(
      { tool: "doc_create_from_template", args: { templateKey: "receipt", fields: {} } },
      "Data berikut masih wajib dilengkapi: Nama Pembayar / Penerima."
    );
    expect(docErrMsg).toContain("Dokumen belum dapat diproses otomatis");
    expect(docErrMsg).not.toContain("Transaksi belum dapat dicatat otomatis");

    const outcome = await FinanceChatOrchestrator.executeAfterDiscussion({
      owner: {
        owner_id: "00000000-0000-0000-0000-000000000011",
        user_id: "00000000-0000-0000-0000-000000000012",
        business_name: "Meseid ID",
        business_type: "jasa",
      } as any,
      payload: {
        channel: "whatsapp",
        external_message_id: "ext-doc-err-1",
        sender_id: "628111",
        chat_id: "120363431344585318@g.us",
        message_text: "Nama pembayar: Budi",
        message_type: "text",
      },
      persona: "assistant",
      isVerifiedOwnerSender: true,
      userMessage: "Nama pembayar: Budi",
      draftReply: "",
      aiResult: {
        reply: "",
        intent: "general",
        sentiment: "neutral",
        summary: "Test doc error prefix",
        transaction: null,
        transactions: [],
        schedule: null,
        finance_mcp: {
          tool: "doc_create_from_template",
          args: { templateKey: "invalid_key", fields: {} },
        },
      } as any,
    });

    expect(outcome.handledByMcp).toBe(true);
    expect(outcome.replyText).toContain("membuat atau memperbarui dokumen");
    expect(outcome.replyText).not.toContain("dicatat ke pembukuan");
  });

  it("6. extractChatResponse tidak diam-diam mengembalikan 'Halo! Ada yang bisa kami bantu?' saat respons model kosong", async () => {
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          id: "resp-empty",
          model: "google/gemini-3.8-flash",
          choices: [{ message: { role: "assistant", content: "" }, finish_reason: "stop" }],
          usage: { prompt_tokens: 100, completion_tokens: 0, total_tokens: 100 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )) as any;

    const prevKey = process.env.AI_GATEWAY_API_KEY;
    process.env.AI_GATEWAY_API_KEY = "test-key";
    try {
      const res = await extractChatResponse(
        "Jadi apa yang masih kurang?",
        "assistant",
        { businessName: "Meseid ID", businessType: "jasa" },
        "google/gemini-3.8-flash"
      );
      expect(res.schema_valid).toBe(false);
      expect(res.reply).not.toContain("Halo! Ada yang bisa kami bantu?");
      expect(res.reply).toContain("respons AI diterima kosong");
    } finally {
      globalThis.fetch = origFetch;
      if (prevKey === undefined) delete process.env.AI_GATEWAY_API_KEY;
      else process.env.AI_GATEWAY_API_KEY = prevKey;
    }
  });
});
