import { describe, expect, it } from "bun:test";
import {
  HybridModerationEvaluator,
  recordModerationViolationAction,
} from "../../../src/modules/chat/moderation";

describe("Moderation Violation Tracking & Strike Counter", () => {
  it("propagates matchedWord, ai_verified decisionSource, and aiReason on AI-confirmed violation", async () => {
    const result = await HybridModerationEvaluator.resolvePending(
      {
        text: "Dasar anjing lo!",
        matchedWord: "anjing",
        category: "profanity",
        warningReply: "⚠️ Pemberitahuan untuk @Pelanggar: ...",
        senderName: "Pelanggar",
        isGroup: true,
        targetId: "120363999@g.us",
        channel: "whatsapp",
        fallbackAllowedResult: { allowed: true, groupPersona: "admin", effectivePersona: "admin" },
        groupPersona: "admin",
        effectivePersona: "admin",
      },
      async () => ({
        content: JSON.stringify({
          is_violation: true,
          reason: "Kata anjing dipakai untuk memaki anggota grup.",
        }),
        model: "mock/free",
        usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2, cost: 0 },
      })
    );

    expect(result.isModerationViolation).toBe(true);
    expect(result.moderationMatchedWord).toBe("anjing");
    expect(result.moderationDecisionSource).toBe("ai_verified");
    expect(result.moderationAiReason).toBe("Kata anjing dipakai untuk memaki anggota grup.");
  });

  it("accumulates strike numbers sequentially across 3 warnings and keeps logs separate", async () => {
    const strikeCounters = new Map<string, number>();
    const insertedLogs: Array<{ strikeNumber: number; matchedWord: any; decisionSource: any }> = [];

    const mockTx: any = (strings: TemplateStringsArray, ...values: any[]) => {
      const sql = strings.join(" ");
      if (sql.includes("INSERT INTO moderation_sender_strikes")) {
        const key = `${values[0]}:${values[1]}:${values[2]}:${values[4]}`;
        const nextCount = (strikeCounters.get(key) || 0) + 1;
        strikeCounters.set(key, nextCount);
        return Promise.resolve([{ warning_count: nextCount }]);
      }
      if (sql.includes("INSERT INTO moderation_violation_logs")) {
        insertedLogs.push({
          matchedWord: values[7],
          decisionSource: values[9],
          strikeNumber: values[11],
        });
        return Promise.resolve([]);
      }
      return Promise.resolve([]);
    };

    const baseInput = {
      ownerId: "11111111-1111-4111-8111-111111111111",
      channel: "whatsapp" as const,
      chatId: "120363999@g.us",
      chatTitle: "Grup Uji",
      senderId: "628111222333",
      senderName: "Pelanggar",
      category: "profanity" as const,
    };

    const s1 = await recordModerationViolationAction(mockTx, {
      ...baseInput,
      matchedWord: "anjing",
      messageText: "Dasar anjing!",
      decisionSource: "ai_verified",
      aiReason: "Makian langsung",
    });
    const s2 = await recordModerationViolationAction(mockTx, {
      ...baseInput,
      matchedWord: "kontol",
      messageText: "dasar kontol",
      decisionSource: "hard_block",
    });
    const s3 = await recordModerationViolationAction(mockTx, {
      ...baseInput,
      matchedWord: "babi",
      messageText: "babi lo",
      decisionSource: "ai_verified",
      aiReason: "Penghinaan personal",
    });

    expect(s1.strikeNumber).toBe(1);
    expect(s2.strikeNumber).toBe(2);
    expect(s3.strikeNumber).toBe(3);
    expect(insertedLogs.length).toBe(3);
    expect(insertedLogs[0]).toEqual({
      matchedWord: "anjing",
      decisionSource: "ai_verified",
      strikeNumber: 1,
    });
    expect(insertedLogs[1]).toEqual({
      matchedWord: "kontol",
      decisionSource: "hard_block",
      strikeNumber: 2,
    });
    expect(insertedLogs[2]).toEqual({
      matchedWord: "babi",
      decisionSource: "ai_verified",
      strikeNumber: 3,
    });
  });
});
