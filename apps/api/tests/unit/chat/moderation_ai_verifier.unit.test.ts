import { describe, expect, it } from "bun:test";
import {
  AiContextVerifier,
  HybridModerationEvaluator,
  InspectContentAction,
  type PendingHybridModeration,
} from "../../../src/modules/chat/moderation";
import { passesGroupTriggerGate } from "../../../src/modules/chat/pipeline/group-trigger-evaluator";
import type { InboundMessageInput } from "../../../src/modules/chat/chat.schema";

function makeAiReply(isViolation: boolean, reason: string) {
  return async () => ({
    content: JSON.stringify({ is_violation: isViolation, reason }),
    model: "mock/free-verifier",
    usage: { prompt_tokens: 10, completion_tokens: 10, total_tokens: 20, cost: 0 },
  });
}

function makeGroupPayload(overrides: Partial<InboundMessageInput> = {}): InboundMessageInput {
  return {
    channel: "whatsapp",
    bot_id: "6281522849183",
    bot_username: "Asisten",
    external_message_id: "msg-1",
    sender_id: "628111222333",
    sender_name: "Budi",
    chat_id: "120363999@g.us",
    chat_type: "group",
    message_type: "text",
    text: "Ada yang lihat anjing peliharaanku enggak?",
    timestamp: Date.now(),
    ...overrides,
  };
}

describe("Two-Stage Hybrid AI Moderation Verifier", () => {
  it("flags ambiguous words with requiresAiVerification=true while Hard-Blocking vulgar/spam/custom", () => {
    const soft = InspectContentAction.execute({
      text: "Ada yang lihat anjing peliharaanku enggak?",
      senderName: "Budi",
      isGroup: true,
    });
    expect(soft.isViolation).toBe(true);
    expect(soft.matchedWord).toBe("anjing");
    expect(soft.requiresAiVerification).toBe(true);

    const mixedWithHard = InspectContentAction.execute({
      text: "Dasar anjing kontol lo",
      senderName: "Rusuh",
      isGroup: true,
    });
    expect(mixedWithHard.isViolation).toBe(true);
    expect(mixedWithHard.matchedWord).toBe("kontol");
    expect(mixedWithHard.requiresAiVerification).toBe(false);

    const customBanned = InspectContentAction.execute({
      text: "cek kompetitor anjing",
      senderName: "User",
      isGroup: true,
      customBannedWords: ["kompetitor"],
    });
    expect(customBanned.isViolation).toBe(true);
    expect(customBanned.category).toBe("custom");
    expect(customBanned.requiresAiVerification).toBe(false);
  });

  it("injects business personalization & quoted context into AI verifier and bypasses benign pet query", async () => {
    let capturedSystem = "";
    let capturedUser = "";

    const pending: PendingHybridModeration = {
      text: "Ada yang lihat anjing peliharaanku enggak?",
      quotedText: "Info hewan hilang sekitar kompleks",
      matchedWord: "anjing",
      category: "profanity",
      warningReply: "⚠️ Pemberitahuan untuk @Budi: ...",
      senderName: "Budi",
      isGroup: true,
      targetId: "120363999@g.us",
      channel: "whatsapp",
      businessName: "Pet Shop Bahagia",
      businessType: "Pet Shop & Klinik Hewan",
      customModerationInstructions: "Izinkan pembahasan anjing/kucing sebagai hewan peliharaan.",
      fallbackAllowedResult: { allowed: false, reason: "group_message_not_mention_or_reply" },
      groupPersona: "admin",
      effectivePersona: "admin",
    };

    const result = await HybridModerationEvaluator.resolvePending(pending, async (opts) => {
      capturedSystem = String(opts.messages[0].content);
      capturedUser = String(opts.messages[1].content);
      return {
        content: JSON.stringify({ is_violation: false, reason: "Mencari hewan peliharaan." }),
        model: "mock/free-verifier",
        usage: { prompt_tokens: 10, completion_tokens: 10, total_tokens: 20, cost: 0 },
      };
    });

    expect(capturedSystem).toContain("Pet Shop Bahagia");
    expect(capturedSystem).toContain("Pet Shop & Klinik Hewan");
    expect(capturedSystem).toContain("Izinkan pembahasan anjing/kucing sebagai hewan peliharaan.");
    expect(capturedUser).toContain("Info hewan hilang sekitar kompleks");
    expect(capturedUser).toContain("<message_to_audit>");
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe("group_message_not_mention_or_reply");
    expect(result.isModerationViolation).toBeUndefined();
  });

  it("forwards benign bypassed message to AI assistant when bot IS mentioned or group mode is direct reply", async () => {
    const mentionedPayload = makeGroupPayload({
      text: "@6281522849183 jual makanan anjing enggak?",
      is_bot_mentioned: true,
    });
    expect(passesGroupTriggerGate(mentionedPayload, "mention_or_reply")).toBe(true);
    expect(passesGroupTriggerGate(makeGroupPayload(), "always")).toBe(true);
    expect(passesGroupTriggerGate(makeGroupPayload(), "mention_or_reply")).toBe(false);

    const res = await HybridModerationEvaluator.resolvePending(
      {
        text: mentionedPayload.text!,
        matchedWord: "anjing",
        category: "profanity",
        warningReply: "⚠️ Pemberitahuan untuk @Budi: ...",
        isGroup: true,
        targetId: mentionedPayload.chat_id,
        channel: "whatsapp",
        fallbackAllowedResult: {
          allowed: true,
          groupPersona: "admin",
          effectivePersona: "admin",
          isVerifiedOwner: false,
        },
        groupPersona: "admin",
        effectivePersona: "admin",
      },
      makeAiReply(false, "Pertanyaan produk pakan hewan.")
    );

    expect(res.allowed).toBe(true);
    expect(res.isModerationViolation).toBeUndefined();
  });

  it("enforces moderation warning when user insults bot or group member even if bot is tagged or in direct-reply mode", async () => {
    const res = await HybridModerationEvaluator.resolvePending(
      {
        text: "@6281522849183 dasar anjing lo bot!",
        matchedWord: "anjing",
        category: "profanity",
        warningReply: "⚠️ Pemberitahuan untuk @Rusuh: Mohon jaga kesopanan.",
        senderName: "Rusuh",
        isGroup: true,
        targetId: "120363999@g.us",
        channel: "whatsapp",
        fallbackAllowedResult: { allowed: true, groupPersona: "admin", effectivePersona: "admin" },
        groupPersona: "admin",
        effectivePersona: "admin",
      },
      makeAiReply(true, "Kalimat mengumpat kepada bot.")
    );

    expect(res.allowed).toBe(true);
    expect(res.isModerationViolation).toBe(true);
    expect(res.moderationCategory).toBe("profanity");
    expect(res.moderationWarningReply).toContain("@Rusuh");
  });

  it("applies fail-open safely for ambiguous terms if AI verifier errors or returns invalid JSON", async () => {
    const onError = await AiContextVerifier.verify({
      text: "Ada yang lihat anjing peliharaanku?",
      matchedWord: "anjing",
      category: "profanity",
      aiCaller: async () => {
        throw new Error("Simulated timeout");
      },
    });
    expect(onError.isViolation).toBe(false);
    expect(onError.fallbackApplied).toBe(true);

    const onBadJson = await AiContextVerifier.verify({
      text: "Ada yang lihat anjing peliharaanku?",
      matchedWord: "anjing",
      category: "profanity",
      aiCaller: async () => ({
        content: "Maaf saya tidak yakin",
        model: "mock",
        usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2, cost: 0 },
      }),
    });
    expect(onBadJson.isViolation).toBe(false);
    expect(onBadJson.fallbackApplied).toBe(true);
  });
});
