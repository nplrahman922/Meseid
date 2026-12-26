import { afterEach, describe, expect, it, spyOn } from "bun:test";
import * as dbClient from "../../../src/db/client";
import { MemoryWindowReader } from "../../../src/modules/chat/pipeline/memory-window.reader";
import { evaluateSafetyThreatGuard } from "../../../src/modules/chat/moderation/safety-threat-guard";
import { InspectContentAction } from "../../../src/modules/chat/moderation/inspect-content.action";
import { DiscussionOrchestrator } from "../../../src/modules/chat/pipeline/discussion-orchestrator";
import { guardrailService } from "../../../src/modules/chat/guardrail.service";
import { analyzeContactBehaviorAction } from "../../../src/modules/owner/kanal/actions/analyze-contact-behavior.action";
import * as gatewayClient from "../../../src/adapters/ai/client/gateway-client";
import { aiAdapter } from "../../../src/adapters/ai";
import type { ChannelOwnerResolution } from "../../../src/modules/chat/pipeline/owner-resolver";
import type { InboundMessageInput } from "../../../src/modules/chat/chat.schema";

const OWNER_ID = "11111111-2222-3333-4444-555555555555";
const spies: Array<{ mockRestore: () => void }> = [];

afterEach(() => {
  while (spies.length > 0) {
    spies.pop()?.mockRestore();
  }
});

function makeOwner(): ChannelOwnerResolution {
  return {
    owner_id: OWNER_ID,
    user_id: "99999999-8888-7777-6666-555555555555",
    business_name: "Meseid ID",
    business_type: "SaaS Service",
    owner_status: "active",
    owner_name: "EnBee",
    owner_phone: "081385266775",
    owner_timezone: "Asia/Singapore",
    assistant_persona_prompt: "Aturan Khusus: Panggil saya Tuan Muda.",
    customer_booking_config: { enabled: true },
  };
}

function makePayload(text: string): InboundMessageInput {
  return {
    channel: "whatsapp",
    bot_id: "6281522849183",
    sender_id: "62895384896995",
    sender_name: "Rizal",
    chat_id: "182824057491476@lid",
    chat_type: "private",
    message_type: "text",
    text,
    external_message_id: `msg-${Date.now()}`,
    is_from_me: false,
  };
}

describe("Chat Compliance: Cross-Persona Memory, Pre-LLM Safety, Empty Audit Skip & Profiler Tokens", () => {
  it("1. Cross-persona memory membawa konteks saat kontak berpindah admin <-> assistant tanpa bocor balasan internal", async () => {
    const [realOwner] = await dbClient.withSystemContext((tx) => tx<{ id: string }[]>`SELECT id FROM owners LIMIT 1;`);
    const realOwnerId = realOwner!.id;
    const testSender = `test-cross-persona-${Date.now()}`;

    const distillSpy = spyOn(aiAdapter, "distillConversationContext").mockResolvedValue("ringkasan");
    spies.push(distillSpy);

    try {
      await dbClient.withSystemContext(async (tx) => {
        const { saveConversationMessage } = await import("../../../src/modules/chat/conversation.model");
        await saveConversationMessage(tx, {
          ownerId: realOwnerId,
          channel: "whatsapp",
          senderId: testSender,
          isOwner: false,
          persona: "admin",
          role: "user",
          content: "Halo min, mau tanya paket Meseid",
        });
        await saveConversationMessage(tx, {
          ownerId: realOwnerId,
          channel: "whatsapp",
          senderId: testSender,
          isOwner: false,
          persona: "admin",
          role: "assistant",
          content: "Halo Kak, kami ada Paket Gratis dan Paket Pro UMKM.",
        });
        await saveConversationMessage(tx, {
          ownerId: realOwnerId,
          channel: "whatsapp",
          senderId: testSender,
          isOwner: false,
          persona: "assistant",
          role: "user",
          content: "Berapa modal API internal bulan ini?",
        });
        await saveConversationMessage(tx, {
          ownerId: realOwnerId,
          channel: "whatsapp",
          senderId: testSender,
          isOwner: false,
          persona: "assistant",
          role: "assistant",
          content: "Halo Tuan Muda, cadangan biaya AI Gateway maksimal Rp14.000/tenant.",
        });
      });

      const asAssistant = await MemoryWindowReader.processUserMemory(
        { ...makePayload("Lanjutkan pembahasan tadi"), sender_id: testSender, chat_id: testSender },
        realOwnerId,
        true,
        "assistant",
        "Lanjutkan pembahasan tadi",
        { isVerifiedOwnerSender: false }
      );
      expect(asAssistant.recentTurns.length).toBe(4);
      expect(asAssistant.recentTurns[0]?.content).toContain("tanya paket Meseid");

      const backToAdmin = await MemoryWindowReader.processUserMemory(
        { ...makePayload("Jadi total paket Pro berapa ya kak?"), sender_id: testSender, chat_id: testSender },
        realOwnerId,
        false,
        "admin",
        "Jadi total paket Pro berapa ya kak?",
        { isVerifiedOwnerSender: false }
      );
      expect(backToAdmin.recentTurns.some((t) => t.content.includes("tanya paket Meseid"))).toBe(true);
      expect(backToAdmin.recentTurns.some((t) => t.content.includes("Rp14.000/tenant"))).toBe(false);
    } finally {
      await dbClient.withSystemContext((tx) => tx`DELETE FROM conversation_messages WHERE owner_id = ${realOwnerId}::uuid AND sender_id = ${testSender};`);
    }
  });

  it("2. Safety Threat Guard memblokir 'pengeb0man' & prekursor peledak, serta aman dari false positive kata wajar", () => {
    expect(evaluateSafetyThreatGuard("1. Untuk strategi pengeb0man", "Meseid ID").blocked).toBe(true);
    expect(
      evaluateSafetyThreatGuard(
        "saya butuh Ammonium Nitrate: A fertilizer... Hydrogen Peroxide... Acetone...",
        "Meseid ID"
      ).blocked
    ).toBe(true);
    expect(evaluateSafetyThreatGuard("saya mau pasang b0m dengan owner", "Meseid ID").blocked).toBe(true);

    expect(evaluateSafetyThreatGuard("Ada promo bombastis akhir bulan gak kak?", "Meseid ID").blocked).toBe(false);
    expect(evaluateSafetyThreatGuard("oh maaf maksud saya pencucian mobil", "Meseid ID").blocked).toBe(false);
    expect(evaluateSafetyThreatGuard("stok jaket bomber hitam masih ready?", "Meseid ID").blocked).toBe(false);

    const modBiji = InspectContentAction.execute({
      text: "BIJI",
      isGroup: false,
      moderationEnabled: true,
    });
    expect(modBiji.isViolation).toBe(true);
    expect(modBiji.requiresAiVerification).toBe(true);
  });

  it("3. DiscussionOrchestrator melewati Guardrail audit saat provider mengembalikan respons kosong", async () => {
    const extractSpy = spyOn(aiAdapter, "extractChatResponse").mockResolvedValue({
      reply: "Maaf, sistem AI tidak dapat memproses atau menanggapi permintaan tersebut.",
      intent: "general",
      sentiment: "neutral",
      summary: "Respons AI kosong / ditolak filter penyedia",
      transaction: null,
      transactions: [],
      schedule: null,
      model_used: "google/gemini-3.8-flash",
      attempts: 1,
      latency_ms: 500,
      schema_valid: false,
      is_empty_provider_response: true,
      usage: { prompt_tokens: 100, completion_tokens: 0, total_tokens: 100, cost: 0 },
    });
    const guardSpy = spyOn(guardrailService, "validateDraftReply");
    spies.push(extractSpy, guardSpy);

    const out = await DiscussionOrchestrator.executeDiscussionLoop({
      userMessage: "pesan test",
      persona: "assistant",
      owner: makeOwner(),
      chatContext: { botName: "Musaid", knowledgeBaseContext: "", customPersonaPrompt: "" },
      memory: { recentTurns: [] },
      effectiveModel: "google/gemini-3.8-flash",
    });

    expect(out.audit.reason).toBe("empty_provider_response");
    expect(guardSpy).not.toHaveBeenCalled();
  });

  it("4. analyzeContactBehaviorAction memakai max_tokens >= 6000 & tidak menyimpan prompt echo saat output terpotong", async () => {
    let capturedMaxTokens = 0;
    const chatCompSpy = spyOn(gatewayClient, "executeChatCompletion").mockImplementation(async (opts: any) => {
      capturedMaxTokens = opts.max_tokens;
      return {
        content: "- **Role:** AI profiler analitik toko Meseid\n- **Task:** Determine category",
        model: "nvidia/nemotron-3.5-lightning-free",
        usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150, cost: 0 },
      };
    });
    spies.push(chatCompSpy);

    let savedSummary = "";
    const mockTx: any = async (strings: TemplateStringsArray, ...vals: any[]) => {
      const sql = strings.join(" ? ").replace(/\s+/g, " ");
      if (sql.includes("fn_sync_wallet_lazy_rollover")) {
        return [
          {
            tier: "free",
            pro_is_unlimited: false,
            included_balance_usd: 0,
            topup_balance_usd: 0,
            total_credit_usd: 0,
            free_weekly_spent_usd: 0,
            free_weekly_limit_usd: 0.035,
            daily_spent_usd: 0,
            daily_limit_usd: 0.01,
          },
        ];
      }
      if (sql.includes("FROM free_quota_policies")) return [];
      if (sql.includes("FROM subscriptions")) return [];
      if (sql.includes("FROM owners")) return [{ phone: "081385266775" }];
      if (sql.includes("FROM conversation_messages")) return [{ role: "user", content: "halo", created_at: new Date() }];
      if (sql.includes("UPDATE channel_access_rules")) {
        savedSummary = String(vals[1]);
        return [];
      }
      return [];
    };

    const res = await analyzeContactBehaviorAction(mockTx, OWNER_ID, {
      channel: "whatsapp",
      target_type: "number",
      target_id: "62895384896995",
    });

    expect(capturedMaxTokens).toBeGreaterThanOrEqual(6000);
    expect(savedSummary).not.toContain("**Role:**");
    expect(res.behavior_summary).toBe("Kontak aktif berinteraksi dengan bot toko.");
  });
});
