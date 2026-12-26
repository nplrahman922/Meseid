import { describe, expect, it, spyOn } from "bun:test";
import { AudioTranscriber } from "../../../src/adapters/ai/audio/audio-transcriber";
import * as defaultFreePresetHelper from "../../../src/modules/chat/pipeline/default-free-preset.helper";
import { listModerationLogsController } from "../../../src/modules/owner/kanal/controllers/list-moderation-logs.controller";
import { moderateInboundAudioAction } from "../../../src/modules/chat/moderation/moderate-inbound-audio.action";
import { AiContextVerifier } from "../../../src/modules/chat/moderation/ai-context-verifier";
import { getDefaultLexicons } from "../../../src/modules/chat/moderation/lexicons";
import { MediaPreprocessor } from "../../../src/modules/chat/pipeline/media-preprocessor";
import type { InboundMessageInput } from "../../../src/modules/chat/chat.schema";

function makeGroupAudioPayload(overrides?: Partial<InboundMessageInput>): InboundMessageInput {
  return {
    channel: "whatsapp",
    bot_id: "6281522849183",
    external_message_id: `msg_audio_${Date.now()}`,
    sender_id: "6281385266775",
    sender_name: "Naufal R",
    chat_id: "120363431344585318@g.us",
    chat_type: "group",
    chat_title: "Test grub",
    message_type: "audio",
    text: "",
    timestamp: Math.floor(Date.now() / 1000),
    attachments: [
      {
        file_type: "audio",
        mime_type: "audio/ogg; codecs=opus",
        data_base64: "ZmFrZV9hdWRpbw==",
      },
    ],
    ...overrides,
  };
}

describe("Group Guard: Moderation Logs Wrapper & Voice Note Audio Moderation", () => {
  it("TC-GRD-01: listModerationLogsController wraps payload inside data.{logs, total} matching strikes API & frontend", async () => {
    const fakeLogs = [
      {
        id: "log-1",
        owner_id: "owner-1",
        channel: "whatsapp",
        chat_id: "120363431344585318@g.us",
        chat_title: "Test grub",
        sender_id: "6281385266775",
        sender_name: "Naufal R",
        category: "profanity",
        matched_word: "kontol",
        message_text: "Kontol mau test fitur aja",
        decision_source: "hard_block",
        ai_reason: null,
        strike_number: 2,
        created_at: new Date().toISOString(),
      },
    ];

    let capturedSqlValues: any[] = [];
    const res = await listModerationLogsController({
      owner: { id: "owner-1" },
      query: { sender_id: "6281385266775", chat_id: "120363431344585318@g.us", limit: "50" },
      runOwnerTx: async (fn) =>
        await fn((async (_strings: TemplateStringsArray, ...values: any[]) => {
          capturedSqlValues = values;
          return fakeLogs;
        }) as any),
    });

    expect(res.status).toBe("ok");
    expect((res as any).data.total).toBe(1);
    expect((res as any).data.logs).toHaveLength(1);
    expect((res as any).data.logs[0].matched_word).toBe("kontol");
    expect(capturedSqlValues).toContain("120363431344585318@g.us");
  });

  it("TC-GRD-02: Blocks offensive Voice Note in mention_or_reply group and populates moderatedText for DB logging", async () => {
    const payload = makeGroupAudioPayload();
    const res = await moderateInboundAudioAction(
      {
        audioBase64: "ZmFrZV9hdWRpbw==",
        mimeType: "audio/ogg; codecs=opus",
        payload,
        isGroup: true,
        targetId: payload.chat_id,
        ruleDisplayName: "Test grub",
        customBannedWords: [],
        activeLexicons: getDefaultLexicons(),
        moderationMode: "smart_ai",
        fallbackAllowedResult: { allowed: false, reason: "group_message_not_mention_or_reply" },
        groupPersona: "assistant",
        effectivePersona: "assistant",
        isVerifiedOwner: true,
      },
      {
        transcribeFn: async () => "Dasar kontol lu semua!",
      }
    );

    expect(res.allowed).toBe(true);
    expect(res.isModerationViolation).toBe(true);
    expect(res.moderationCategory).toBe("profanity");
    expect(res.moderationMatchedWord).toBe("kontol");
    expect(res.moderatedText).toBe("Dasar kontol lu semua!");
    expect(res.moderationWarningReply).toContain("Pemberitahuan untuk @Naufal R");
  });

  it("TC-GRD-03: Verifies ambiguous Voice Note words with AI Verifier and keeps safe non-mention VN ignored", async () => {
    const payload = makeGroupAudioPayload();
    const safeIgnored = await moderateInboundAudioAction(
      {
        audioBase64: "ZmFrZV9hdWRpbw==",
        mimeType: "audio/ogg; codecs=opus",
        payload,
        isGroup: true,
        targetId: payload.chat_id,
        ruleDisplayName: "Test grub",
        customBannedWords: [],
        activeLexicons: getDefaultLexicons(),
        moderationMode: "smart_ai",
        fallbackAllowedResult: { allowed: false, reason: "group_message_not_mention_or_reply" },
        groupPersona: "assistant",
        effectivePersona: "assistant",
        isVerifiedOwner: true,
      },
      {
        transcribeFn: async () => "Halo teman-teman selamat malam, anjing peliharaan saya lucu ya",
        aiCaller: async () => ({
          content: JSON.stringify({ is_violation: false, reason: "Membicarakan hewan peliharaan." }),
          model: "nvidia/nemotron-3.5-lightning-free",
        }),
      }
    );

    expect(safeIgnored.allowed).toBe(false);
    expect(safeIgnored.reason).toBe("group_message_not_mention_or_reply");
    expect(safeIgnored.isModerationViolation).toBeUndefined();
    expect(safeIgnored.preTranscribedAudioText).toContain("anjing peliharaan");
  });

  it("TC-GRD-04: MediaPreprocessor reuses preTranscribedAudioText without calling AudioTranscriber twice", async () => {
    const payload = makeGroupAudioPayload();
    const mediaRes = await MediaPreprocessor.preprocess({
      payload,
      preset: {
        id: "p1",
        preset_code: "gemini-38-flash",
        display_name: "Gemini 3.8 Flash",
        badge: "Fast",
        description: "",
        tier_required: "pro",
        model_id: "google/gemini-3.8-flash",
        fallback_model_id: "google/gemini-2.5-flash",
        temperature: 0.2,
        max_tokens: 4000,
        confidence_threshold: 0.85,
        system_prompt_style: "strict_json",
        strip_thinking_tags: false,
        supports_vision: true,
        supports_audio: true,
        supports_web_search: true,
        supports_reasoning: true,
        score: 99,
        extra_params: {},
        is_active: true,
        priority_order: 1,
      },
      isOwner: true,
      initialText: "",
      preTranscribedAudioText: "Tolong cek jadwal hari ini dong",
    });

    expect(mediaRes.earlyResponse).toBeUndefined();
    expect(mediaRes.rawUserMessage).toBe("Tolong cek jadwal hari ini dong");
  });

  it("TC-GRD-05: AiContextVerifier allocates sufficient max_tokens (>= 4096) for reasoning models", async () => {
    let seenMaxTokens = 0;
    const verdict = await AiContextVerifier.verify({
      text: "Babi lah, sori cuma test",
      matchedWord: "babi",
      category: "profanity",
      isGroup: true,
      aiCaller: async (opts) => {
        seenMaxTokens = opts.max_tokens || 0;
        return {
          content: JSON.stringify({ is_violation: true, reason: "Umpatan kasar langsung." }),
          model: "nvidia/nemotron-3.5-lightning-free",
        };
      },
    });

    expect(seenMaxTokens).toBeGreaterThanOrEqual(4096);
    expect(verdict.isViolation).toBe(true);
  });

  it("TC-GRD-06: Skips audio transcription and moderation when supportsAudio is false", async () => {
    const payload = makeGroupAudioPayload();
    let transcribeCalled = false;
    const res = await moderateInboundAudioAction(
      {
        audioBase64: "ZmFrZV9hdWRpbw==",
        mimeType: "audio/ogg; codecs=opus",
        payload,
        isGroup: true,
        targetId: payload.chat_id,
        ruleDisplayName: "Test grub",
        customBannedWords: [],
        activeLexicons: getDefaultLexicons(),
        moderationMode: "smart_ai",
        fallbackAllowedResult: { allowed: false, reason: "group_message_not_mention_or_reply" },
        groupPersona: "assistant",
        effectivePersona: "assistant",
        isVerifiedOwner: true,
        supportsAudio: false,
      },
      {
        transcribeFn: async () => {
          transcribeCalled = true;
          return "Kontol";
        },
      }
    );

    expect(transcribeCalled).toBe(false);
    expect(res).toEqual({ allowed: false, reason: "group_message_not_mention_or_reply" });
  });

  it("TC-GRD-07: AudioTranscriber.transcribeAudio succeeds even if invoked as an unbound callback", async () => {
    const prevFetch = globalThis.fetch;
    const credSpy = spyOn(defaultFreePresetHelper, "resolveActiveDbProviderCredentials").mockResolvedValueOnce({
      apiKey: "test-db-gateway-key",
      baseUrl: "https://ai-gateway.vercel.sh/v1",
      providerSlug: "vercel_gateway",
    } as any);
    let capturedUrl = "";
    let capturedModel = "";
    globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
      capturedUrl = String(url);
      capturedModel = (init?.headers as Record<string, string>)?.["ai-model-id"] || "";
      return new Response(JSON.stringify({ text: "Eh anjing lu, babi lu, kampret lu" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;

    try {
      const unboundFn = AudioTranscriber.transcribeAudio;
      const transcript = await unboundFn({
        audioBase64: "ZmFrZV9hdWRpbw==",
        mimeType: "audio/ogg; codecs=opus",
      });
      expect(capturedUrl).toContain("transcription-model");
      expect(capturedModel).toBe("openai/gpt-4o-transcribe");
      expect(transcript).toBe("Eh anjing lu, babi lu, kampret lu");
    } finally {
      globalThis.fetch = prevFetch;
      credSpy.mockRestore();
    }
  });
});
