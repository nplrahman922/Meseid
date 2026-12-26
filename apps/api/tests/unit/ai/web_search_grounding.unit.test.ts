import { describe, it, expect, spyOn } from "bun:test";
import { WebSearchToolsBuilder, DEFAULT_GATEWAY_SEARCH_TOOL } from "../../../src/adapters/ai/client/web-search-tools.builder";
import { executeChatCompletion } from "../../../src/adapters/ai/client/gateway-client";
import * as chatFallback from "../../../src/adapters/ai/client/chat-fallback";
import { extractChatResponse } from "../../../src/adapters/ai/extractor/chat-extractor";
import { modelProfilesRegistry } from "../../../src/adapters/ai/eval/model-profiles.registry";
import { PromptEngine } from "../../../src/adapters/ai/prompts/prompt-engine";

describe("Web Search Grounding & Model Profile Alignment Tests", () => {
  it("1. WebSearchToolsBuilder memasang vercel:perplexity_search dan top_p untuk model Gemini Pro ber-search_grounding", () => {
    const opts = WebSearchToolsBuilder.applyForModel("google/gemini-3.8-flash", {
      model: "google/gemini-3.8-flash",
      messages: [{ role: "user", content: "berita terbaru" }],
      temperature: 0.2,
      web_search_config: {
        enabled: true,
        extra_params: { top_p: 0.95, search_grounding: true },
      },
    });

    expect(opts.tools).toEqual([{ type: DEFAULT_GATEWAY_SEARCH_TOOL }]);
    expect(opts.top_p).toBe(0.95);
  });

  it("2. WebSearchToolsBuilder menghormati override search_tool_type yang valid", () => {
    const opts = WebSearchToolsBuilder.applyForModel("google/gemini-2.5-flash", {
      model: "google/gemini-2.5-flash",
      messages: [{ role: "user", content: "riset" }],
      web_search_config: {
        enabled: true,
        extra_params: { search_grounding: true, search_tool_type: "vercel:exa_search" },
      },
    });

    expect(opts.tools).toEqual([{ type: "vercel:exa_search" }]);
  });

  it("3. WebSearchToolsBuilder tidak memasang tools pada perplexity/sonar maupun model fallback gratis", () => {
    const sonarOpts = WebSearchToolsBuilder.applyForModel("perplexity/sonar", {
      model: "perplexity/sonar",
      messages: [{ role: "user", content: "cve terbaru" }],
      web_search_config: {
        enabled: true,
        extra_params: { top_p: 0.9, search_grounding: true },
      },
    });
    expect(sonarOpts.tools).toBeUndefined();
    expect(sonarOpts.top_p).toBe(0.9);

    const fallbackFreeOpts = WebSearchToolsBuilder.applyForModel("nvidia/nemotron-3.5-lightning-free", {
      model: "google/gemini-3.8-flash",
      messages: [{ role: "user", content: "halo" }],
      web_search_config: {
        enabled: true,
        extra_params: { top_p: 0.95, search_grounding: true },
      },
    });
    expect(fallbackFreeOpts.tools).toBeUndefined();
  });

  it("4. executeChatCompletion meneruskan tools dan top_p ke payload JSON HTTP Vercel AI Gateway", async () => {
    let capturedBody: any = null;
    const fetchSpy = spyOn(globalThis, "fetch").mockImplementation(async (_input: any, init?: RequestInit) => {
      capturedBody = JSON.parse(String(init?.body || "{}"));
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: "Hasil pencarian mock" }, finish_reason: "stop" }],
          usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15, cost: 0 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });

    try {
      await executeChatCompletion(
        {
          model: "google/gemini-3.8-flash",
          messages: [{ role: "user", content: "cek berita" }],
          temperature: 0.2,
          top_p: 0.95,
          tools: [{ type: "vercel:perplexity_search" }],
        },
        { baseUrl: "https://ai-gateway.vercel.sh/v1", apiKey: "test-key" }
      );

      expect(capturedBody?.model).toBe("google/gemini-3.8-flash");
      expect(capturedBody?.top_p).toBe(0.95);
      expect(capturedBody?.tools).toEqual([{ type: "vercel:perplexity_search" }]);
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it("5. PromptEngine menyertakan instruksi pencarian web aktif hanya untuk persona assistant saat supportsWebSearch=true", () => {
    PromptEngine.clearCache();

    const assistantWithSearch = PromptEngine.compileSystemPrompt({
      persona: "assistant",
      businessContext: { businessName: "Meseid ID", supportsWebSearch: true },
      modelProfile: modelProfilesRegistry.getProfile("google/gemini-3.8-flash"),
    });
    expect(assistantWithSearch).toContain("KEMAMPUAN PENCARIAN WEB REAL-TIME (AKTIF)");

    const adminWithSearch = PromptEngine.compileSystemPrompt({
      persona: "admin",
      businessContext: { businessName: "Meseid ID", supportsWebSearch: true },
      modelProfile: modelProfilesRegistry.getProfile("google/gemini-3.8-flash"),
    });
    expect(adminWithSearch).not.toContain("KEMAMPUAN PENCARIAN WEB REAL-TIME (AKTIF)");
  });

  it("6. ModelProfilesRegistry menyelaraskan profil perplexity/sonar dan google/gemini-3.8-flash", () => {
    const sonarProfile = modelProfilesRegistry.getProfile("perplexity/sonar");
    expect(sonarProfile.promptStyle).toBe("plain_text_regex");
    expect(sonarProfile.supportsJsonMode).toBe(false);
    expect(sonarProfile.fallbackModelId).toBeNull();

    const gemini38Profile = modelProfilesRegistry.getProfile("google/gemini-3.8-flash");
    expect(gemini38Profile.promptStyle).toBe("strict_json");
    expect(gemini38Profile.fallbackModelId).toBeNull();
  });

  it("7. extractChatResponse tetap mempertahankan MCP tool_calls saat perplexity/sonar fallback ke google/gemini-2.5-flash", async () => {
    const fallbackSpy = spyOn(chatFallback, "chatWithFallback").mockResolvedValueOnce({
      content: "",
      model: "google/gemini-2.5-flash",
      usage: { prompt_tokens: 100, completion_tokens: 20, total_tokens: 120, cost: 0 },
      attempts: 2,
      tool_calls: [
        {
          function: {
            name: "doc_create_from_template",
            arguments: JSON.stringify({ templateKey: "receipt", fields: { recipientName: "Andi Wijaya" } }),
          },
        },
      ],
    });

    try {
      const res = await extractChatResponse(
        "Buatkan kuitansi Andi Wijaya",
        "assistant",
        { businessName: "Meseid ID", businessType: "Jasa" },
        "perplexity/sonar",
        {
          fallbackModelId: "google/gemini-2.5-flash",
          tools: [{ type: "function", function: { name: "doc_create_from_template" } }],
        }
      );

      expect(res.model_used).toBe("google/gemini-2.5-flash");
      expect(res.attempts).toBe(2);
      expect(res.schema_valid).toBe(true);
      expect(res.finance_mcp?.function?.name).toBe("doc_create_from_template");
    } finally {
      fallbackSpy.mockRestore();
    }
  });

  it("8. extractChatResponse menjaga perilaku plain_text_regex tetap utuh saat perplexity/sonar membalas langsung atau fallback chat biasa", async () => {
    const directSonarSpy = spyOn(chatFallback, "chatWithFallback").mockResolvedValueOnce({
      content: "Harga emas Antam hari ini berada di kisaran **Rp 1.500.000** per gram.",
      model: "perplexity/sonar",
      usage: { prompt_tokens: 80, completion_tokens: 25, total_tokens: 105, cost: 0 },
      attempts: 1,
    });

    try {
      const directRes = await extractChatResponse(
        "Cek harga emas hari ini",
        "assistant",
        { businessName: "Meseid ID", businessType: "Ritel" },
        "perplexity/sonar"
      );
      expect(directRes.model_used).toBe("perplexity/sonar");
      expect(directRes.schema_valid).toBe(true);
      expect(directRes.intent).toBe("general");
      expect(directRes.reply).toContain("*Rp 1.500.000*");
      expect(directRes.finance_mcp).toBeUndefined();
    } finally {
      directSonarSpy.mockRestore();
    }

    const fallbackPlainSpy = spyOn(chatFallback, "chatWithFallback").mockResolvedValueOnce({
      content: "Cuaca Jakarta hari ini cerah berawan ya, Bos!",
      model: "google/gemini-2.5-flash",
      usage: { prompt_tokens: 70, completion_tokens: 15, total_tokens: 85, cost: 0 },
      attempts: 2,
    });

    try {
      const fbRes = await extractChatResponse(
        "Cuaca Jakarta?",
        "assistant",
        { businessName: "Meseid ID", businessType: "Ritel" },
        "perplexity/sonar",
        { fallbackModelId: "google/gemini-2.5-flash" }
      );
      expect(fbRes.model_used).toBe("google/gemini-2.5-flash");
      expect(fbRes.attempts).toBe(2);
      expect(fbRes.schema_valid).toBe(true);
      expect(fbRes.reply).toBe("Cuaca Jakarta hari ini cerah berawan ya, Bos!");
      expect(fbRes.finance_mcp).toBeUndefined();
    } finally {
      fallbackPlainSpy.mockRestore();
    }
  });

  it("9. extractChatResponse berjalan ketat tanpa fallback lintas model saat model utama gagal (1 percobaan lalu lempar error)", async () => {
    let callCount = 0;
    const requestedModels: string[] = [];
    const fetchSpy = spyOn(globalThis, "fetch").mockImplementation(async (_input: any, init?: RequestInit) => {
      callCount++;
      const body = JSON.parse(String(init?.body || "{}"));
      requestedModels.push(body.model);
      return new Response(
        JSON.stringify({ error: { message: "Upstream model unavailable", type: "service_unavailable" } }),
        { status: 503, headers: { "Content-Type": "application/json" } }
      );
    });

    try {
      let caughtError: any = null;
      try {
        await extractChatResponse(
          "Halo tes gangguan",
          "assistant",
          { businessName: "Meseid ID", businessType: "Ritel" },
          "google/gemini-3.8-flash",
          {
            fallbackModelId: "google/gemini-2.5-flash",
            providerConfig: { baseUrl: "https://ai-gateway.vercel.sh/v1", apiKey: "test-db-key" },
            attachments: [{ file_type: "photo", mime_type: "image/jpeg", data_base64: "AQID" }],
          }
        );
      } catch (err) {
        caughtError = err;
      }

      expect(callCount).toBe(1);
      expect(requestedModels).toEqual(["google/gemini-3.8-flash"]);
      expect(caughtError).toBeInstanceOf(Error);
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it("10. extractChatResponse pada persona admin membuang transaksi/MCP dan membatasi schedule hanya ke create", async () => {
    const adminLeakSpy = spyOn(chatFallback, "chatWithFallback").mockResolvedValueOnce({
      content: JSON.stringify({
        reply: "Mohon maaf, fitur pencatatan kas tidak tersedia di layanan CS toko.",
        intent: "expense",
        sentiment: "neutral",
        summary: "Uji isolasi admin",
        transactions: [{ type: "expense", amount: 50000, category: "Kas", notes: "Tes ilegal" }],
        transaction: { type: "expense", amount: 50000, category: "Kas", notes: "Tes ilegal" },
        schedule: { action: "delete", target_title: "Rapat Owner" },
        finance_mcp: { tool: "finance_record_transaction", args: { amount: 50000 } },
      }),
      model: "google/gemini-2.5-flash",
      usage: { prompt_tokens: 50, completion_tokens: 40, total_tokens: 90, cost: 0 },
      attempts: 1,
    });

    try {
      const res = await extractChatResponse(
        "Catat pengeluaran 50rb",
        "admin",
        { businessName: "Meseid ID", businessType: "Ritel" },
        "google/gemini-2.5-flash"
      );

      expect(res.transaction).toBeNull();
      expect(res.transactions).toEqual([]);
      expect(res.finance_mcp).toBeUndefined();
      expect(res.schedule).toBeNull();
      expect(res.intent).toBe("general");
    } finally {
      adminLeakSpy.mockRestore();
    }
  });
});
