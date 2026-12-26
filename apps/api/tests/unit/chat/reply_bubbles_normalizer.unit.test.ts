import { describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import {
  MAX_REPLY_BUBBLES,
  normalizeExtractedReplyBubbles,
  resolveFinalReplyBubbles,
  stripLeakedInternalPromptMarkers,
} from "../../../src/adapters/ai/extractor/reply-bubbles.normalizer";
import { PromptEngine } from "../../../src/adapters/ai/prompts/prompt-engine";
import { modelProfilesRegistry } from "../../../src/adapters/ai/eval/model-profiles.registry";

describe("Multi-Bubble Natural Reply Normalizer, Prompt Guide & AGENTS.md Limits", () => {
  it("1. Membersihkan marker internal [BUBBLE_TERPISAH] dan [KB_MEDIA_ID: ...]", () => {
    const cleaned = stripLeakedInternalPromptMarkers(
      "Siap Kak! [BUBBLE_TERPISAH] Berikut formulirnya [KB_MEDIA_ID: 02f866e6-df69-4557-abbd-207a83dcc64d | Foto: 1 file]."
    );
    expect(cleaned).not.toContain("BUBBLE_TERPISAH");
    expect(cleaned).not.toContain("KB_MEDIA_ID");
    expect(cleaned).toContain("Siap Kak!");
  });

  it("2. Menormalkan 2 bubble (pengantar + formulir murni) dan membatasi keras maksimal 3 bubble", () => {
    const two = normalizeExtractedReplyBubbles({
      rawBubbles: [
        "Siap Kak! Mohon bantu isi formulir berikut ya:",
        "DATA CALON PESERTA COURSE\nNama:\nDomisili:\nTERIMAKASIH",
      ],
      fallbackReply: "fallback",
      multiBubbleEnabled: true,
    });
    expect(two.replyBubbles).toHaveLength(2);
    expect(two.replyBubbles![1]).toStartWith("DATA CALON PESERTA COURSE");
    expect(two.reply).toContain("DATA CALON PESERTA COURSE");

    const five = normalizeExtractedReplyBubbles({
      rawBubbles: [
        "Bubble pertama pengantar cukup panjang",
        "Bubble kedua rincian paket resmi",
        "Bubble ketiga template pembayaran resmi",
        "Bubble keempat penutup tambahan",
        "Bubble kelima salam hangat akhir",
      ],
      fallbackReply: "fallback",
      multiBubbleEnabled: true,
    });
    expect(five.replyBubbles).toHaveLength(MAX_REPLY_BUBBLES);
    expect(five.replyBubbles![2]).toContain("Bubble keempat");
    expect(five.replyBubbles![2]).toContain("Bubble kelima");
  });

  it("3. Menggabungkan fragmen terlalu pendek (< 12 karakter) dan menonaktifkan multi-bubble saat toggle OFF", () => {
    const shortFrag = normalizeExtractedReplyBubbles({
      rawBubbles: ["Siap Kak!", "Ini formulir lengkap untuk pendaftaran kursus Kakak."],
      fallbackReply: "fallback",
      multiBubbleEnabled: true,
    });
    expect(shortFrag.replyBubbles).toBeUndefined();
    expect(shortFrag.reply).toContain("Siap Kak!");

    const disabled = normalizeExtractedReplyBubbles({
      rawBubbles: [
        "Siap Kak! Untuk daftar silakan isi form berikut.",
        "DATA CALON PESERTA COURSE\nNama:\nDomisili:",
      ],
      fallbackReply: "Balasan tunggal utuh",
      multiBubbleEnabled: false,
    });
    expect(disabled.replyBubbles).toBeUndefined();
    expect(disabled.reply).toBe("Balasan tunggal utuh");
  });

  it("4. resolveFinalReplyBubbles memaksa 1 bubble pada grup, mode assistant, toggle OFF, atau override Guardrail", () => {
    const raw = [
      "Siap Kak Kemlas! Datanya sudah lengkap untuk Privat Online AutoCAD Basic.",
      "Terima kasih atas kepercayaannya terhadap Akademi Arsitek. Mohon kirimkan bukti transfer.",
    ];
    const joined = raw.join("\n\n");

    const validAdminDm = resolveFinalReplyBubbles({
      enabled: true,
      isGroup: false,
      persona: "admin",
      rawBubbles: raw,
      finalReply: joined,
      styleBubble: (t) => t,
    });
    expect(validAdminDm).toHaveLength(2);

    expect(
      resolveFinalReplyBubbles({
        enabled: true,
        isGroup: true,
        persona: "admin",
        rawBubbles: raw,
        finalReply: joined,
        styleBubble: (t) => t,
      })
    ).toBeUndefined();

    expect(
      resolveFinalReplyBubbles({
        enabled: true,
        isGroup: false,
        persona: "assistant",
        rawBubbles: raw,
        finalReply: joined,
        styleBubble: (t) => t,
      })
    ).toBeUndefined();

    expect(
      resolveFinalReplyBubbles({
        enabled: true,
        isGroup: false,
        persona: "admin",
        rawBubbles: raw,
        finalReply: "Mohon maaf, informasi internal bersifat rahasia.",
        styleBubble: (t) => t,
      })
    ).toBeUndefined();
  });

  it("5. PromptEngine hanya menyuntikkan multi-bubble-guide.md untuk Admin Toko DM saat toggle aktif", () => {
    PromptEngine.clearCache();
    const profile = modelProfilesRegistry.getProfile("google/gemini-2.5-flash");

    const adminOn = PromptEngine.compileSystemPrompt({
      persona: "admin",
      modelProfile: profile,
      businessContext: {
        businessName: "Akademi Arsitek",
        multiBubbleReplyEnabled: true,
        isGroup: false,
      },
    });
    expect(adminOn).toContain("GAYA KIRIM MULTI-PESAN NATURAL");
    expect(adminOn).toContain("[BUBBLE_TERPISAH]");

    const adminOff = PromptEngine.compileSystemPrompt({
      persona: "admin",
      modelProfile: profile,
      businessContext: {
        businessName: "Akademi Arsitek",
        multiBubbleReplyEnabled: false,
        isGroup: false,
      },
    });
    expect(adminOff).not.toContain("GAYA KIRIM MULTI-PESAN NATURAL");

    const adminGroup = PromptEngine.compileSystemPrompt({
      persona: "admin",
      modelProfile: profile,
      businessContext: {
        businessName: "Akademi Arsitek",
        multiBubbleReplyEnabled: true,
        isGroup: true,
      },
    });
    expect(adminGroup).not.toContain("GAYA KIRIM MULTI-PESAN NATURAL");

    const assistantOn = PromptEngine.compileSystemPrompt({
      persona: "assistant",
      modelProfile: profile,
      businessContext: {
        businessName: "Akademi Arsitek",
        multiBubbleReplyEnabled: true,
        isGroup: false,
      },
    });
    expect(assistantOn).not.toContain("GAYA KIRIM MULTI-PESAN NATURAL");
  });

  it("6. Kepatuhan AGENTS.md: seluruh berkas baru & terdampak <= 400 baris", () => {
    const repoRoot = path.resolve(__dirname, "../../../../..");
    const files = [
      "apps/api/src/adapters/ai/extractor/reply-bubbles.normalizer.ts",
      "apps/api/src/adapters/ai/extractor/chat-extractor.ts",
      "apps/api/src/modules/chat/pipeline/context-loader.ts",
      "apps/api/src/modules/chat/pipeline/discussion-orchestrator.ts",
      "apps/api/src/modules/chat/pipeline/reply-finalizer.ts",
      "apps/api/src/modules/chat/chat.service.ts",
      "apps/bot/src/common/multi-bubble.helper.ts",
      "apps/bot/src/telegram/formatters/telegram-multi-bubble.sender.ts",
      "apps/bot/src/whatsapp/dispatch/whatsapp-multi-bubble.dispatcher.ts",
      "apps/bot/src/telegram/controllers/chat.controller.ts",
      "apps/bot/src/whatsapp/dispatch/inbound-reply.dispatcher.ts",
      "apps/web/src/panels/users/persona-bot/PersonaBotRoot.svelte",
      "apps/web/src/panels/users/persona-bot/components/PersonaConfigForm.svelte",
      "apps/web/src/panels/users/persona-bot/components/MultiBubbleToggleCard.svelte",
      "apps/web/src/panels/users/persona-bot/components/PersonaPreviewCard.svelte",
      "apps/web/src/panels/users/knowledge-base/KnowledgeBaseRoot.svelte",
      "apps/web/src/panels/users/knowledge-base/components/AddEntryModal.svelte",
      "apps/web/src/panels/users/knowledge-base/components/BusinessEntriesCard.svelte",
    ];
    for (const rel of files) {
      const full = path.join(repoRoot, rel);
      const count = fs.readFileSync(full, "utf8").split("\n").length;
      expect(count).toBeLessThanOrEqual(400);
    }
  });
});
