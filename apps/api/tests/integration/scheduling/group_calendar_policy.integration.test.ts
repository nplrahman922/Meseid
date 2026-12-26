import { afterEach, describe, expect, it, spyOn } from "bun:test";
import * as dbClient from "../../../src/db/client";
import { PromptEngine } from "../../../src/adapters/ai/prompts/prompt-engine";
import { BookkeepingPersister } from "../../../src/modules/chat/pipeline/bookkeeping-persister";
import { ChatPersister } from "../../../src/modules/chat/pipeline/chat-persister";
import { ContextLoader } from "../../../src/modules/chat/pipeline/context-loader";
import { ReplyFinalizer } from "../../../src/modules/chat/pipeline/reply-finalizer";
import { ScheduleCustomerBookingHandler } from "../../../src/modules/chat/pipeline/schedule-customer-booking.handler";
import {
  canProcessScheduleInChat,
  guardGroupCalendarAiReply,
} from "../../../src/modules/chat/pipeline/schedule-group-guard.helper";
import { ScheduleOwnerAiExecutor } from "../../../src/modules/chat/pipeline/schedule-owner-ai.executor";
import type { ChannelOwnerResolution } from "../../../src/modules/chat/pipeline/owner-resolver";
import type { InboundMessageInput } from "../../../src/modules/chat/chat.schema";

const mockOwner: ChannelOwnerResolution = {
  owner_id: "ce24e317-125f-46b5-9b19-2ebcd3b4827d",
  user_id: "47971049-685b-4f1e-81aa-9756cd75a428",
  business_name: "EnBee",
  business_type: "Jasa Teknologi",
  owner_status: "active",
  owner_name: "EnBee",
  owner_phone: "+6281385266775",
  owner_timezone: "Asia/Makassar",
  assistant_persona_prompt: "Panggil saya Tuan Muda",
};

const spies: Array<{ mockRestore: () => void }> = [];

afterEach(() => {
  while (spies.length > 0) {
    spies.pop()?.mockRestore();
  }
});

describe("Group Google Calendar Policy (Opsi B: Blocked di Admin, Active di Assistant)", () => {
  it("canProcessScheduleInChat mengaktifkan alur jadwal untuk grup mode assistant dan memblokir grup mode admin", () => {
    expect(canProcessScheduleInChat(true)).toBe(false);
    expect(canProcessScheduleInChat(false)).toBe(true);
    expect(canProcessScheduleInChat({ isGroup: true, persona: "admin" })).toBe(false);
    expect(canProcessScheduleInChat({ isGroup: true, persona: "assistant" })).toBe(true);
    expect(canProcessScheduleInChat({ isGroup: false, persona: "assistant" })).toBe(true);
  });

  it("ReplyFinalizer.finalizeAndPersist memblokir jadwal di grup mode admin dan meneruskan executor jadwal di grup mode assistant", async () => {
    const ownerExecSpy = spyOn(ScheduleOwnerAiExecutor, "execute").mockResolvedValue({
      handled: true,
      replyText: "📅 *Konfirmasi Draf Jadwal*\n\nKetik *Ya* untuk konfirmasi.",
    });
    const bookingSpy = spyOn(ScheduleCustomerBookingHandler, "handleAiScheduleFallback");
    const persistBookSpy = spyOn(BookkeepingPersister, "persistTransactions").mockResolvedValue(0);
    const saveTurnSpy = spyOn(ChatPersister, "persistAssistantResponse").mockResolvedValue(undefined);
    spies.push(ownerExecSpy, bookingSpy, persistBookSpy, saveTurnSpy);

    const waGroupPayload: InboundMessageInput = {
      channel: "whatsapp",
      bot_id: "owner_ce24e317_125f_46b5_9b19_2ebcd3b4827d",
      external_message_id: "msg-grp-1",
      sender_id: "62855500011@s.whatsapp.net",
      sender_name: "Zharif Aziz",
      chat_id: "12036399999999@g.us",
      chat_type: "group",
      message_type: "text",
      text: "Jadwalkan rapat penting 1 jam kedepan",
      timestamp: Math.floor(Date.now() / 1000),
    };

    const resAssistantGroup = await ReplyFinalizer.finalizeAndPersist({
      owner: mockOwner,
      payload: waGroupPayload,
      isOwner: true,
      isVerifiedOwnerSender: false,
      isGroup: true,
      persona: "assistant",
      userMessage: waGroupPayload.text!,
      rawReply: "Baik, ini drafnya.",
      aiResult: {
        intent: "schedule",
        schedule: {
          action: "create",
          title: "Rapat Penting",
          start_at: "2026-11-16T09:00:00+08:00",
          end_at: "2026-11-16T10:00:00+08:00",
        },
      },
      startTimeMs: Date.now(),
    });
    expect(ownerExecSpy).toHaveBeenCalledTimes(1);
    expect(ownerExecSpy.mock.calls[0]?.[0]?.draftScope).toMatchObject({
      isGroup: true,
      chatId: "12036399999999@g.us",
      senderId: "62855500011@s.whatsapp.net",
      senderName: "Zharif Aziz",
      isVerifiedOwnerSender: false,
    });
    expect(resAssistantGroup.reply_text).toContain("Konfirmasi Draf Jadwal");

    const tgGroupPayload: InboundMessageInput = {
      channel: "telegram",
      bot_id: "123456",
      external_message_id: "msg-tg-grp-1",
      sender_id: "99887766",
      sender_name: "Member Grup",
      chat_id: "-100123456789",
      chat_type: "supergroup",
      message_type: "text",
      text: "Mau booking jadwal besok jam 10 pagi",
      timestamp: Math.floor(Date.now() / 1000),
    };

    const resAdminGroup = await ReplyFinalizer.finalizeAndPersist({
      owner: mockOwner,
      payload: tgGroupPayload,
      isOwner: false,
      isGroup: true,
      persona: "admin",
      userMessage: tgGroupPayload.text!,
      rawReply: "Maaf, pemesanan jadwal tidak tersedia lewat grup.",
      aiResult: {
        intent: "schedule",
        schedule: {
          action: "create",
          title: "Konsultasi",
          start_at: "2026-11-16T10:00:00+08:00",
          end_at: "2026-11-16T11:00:00+08:00",
        },
      },
      startTimeMs: Date.now(),
    });

    expect(ownerExecSpy).toHaveBeenCalledTimes(1);
    expect(bookingSpy).not.toHaveBeenCalled();
    expect(resAdminGroup.reply_text).toContain("grup");
  });

  it("ContextLoader menyembunyikan jadwal di grup admin, dan di grup assistant hanya membuka judul agenda asal grup tersebut", async () => {
    let queriedSchedulesCount = 0;

    const dbSpy = spyOn(dbClient, "withOwnerContext").mockImplementation(
      async (_ownerId, _userId, fn) => {
        const fakeTx: any = async (strings: TemplateStringsArray) => {
          const sql = strings.join(" ? ").replace(/\s+/g, " ");
          if (sql.includes("FROM bot_configs")) {
            return [
              {
                assistant_bot_name: "Lumi",
                admin_bot_name: "Admin Lumi",
                admin_persona_prompt: null,
                assistant_persona_prompt: "Panggil saya Tuan Muda",
                admin_language: "auto",
                assistant_language: "auto",
                schedule_reminder_config: null,
              },
            ];
          }
          if (sql.includes("FROM knowledge_base")) {
            return [{ category: "produk", title: "Jasa Web", content: "Mulai 500rb" }];
          }
          if (sql.includes("FROM schedules")) {
            queriedSchedulesCount++;
            return [
              {
                title: "Meeting Rahasia Investor",
                start_at: new Date("2026-11-15T09:00:00Z"),
                end_at: new Date("2026-11-15T10:00:00Z"),
                origin_chat_id: null,
              },
              {
                title: "Rapat Sprint Tim",
                start_at: new Date("2026-11-15T11:00:00Z"),
                end_at: new Date("2026-11-15T12:00:00Z"),
                origin_chat_id: "12036399999999@g.us",
              },
            ];
          }
          return [];
        };
        return await fn(fakeTx);
      }
    );
    spies.push(dbSpy);

    const adminGroupCtx = await ContextLoader.loadChatContext(mockOwner, false, {
      isGroup: true,
      chatId: "12036399999999@g.us",
    });
    expect(queriedSchedulesCount).toBe(0);
    expect(adminGroupCtx.knowledgeBaseContext).not.toContain("Meeting Rahasia Investor");

    const assistantGroupCtx = await ContextLoader.loadChatContext(mockOwner, true, {
      isGroup: true,
      chatId: "12036399999999@g.us",
      senderId: "62855500011",
    });
    expect(queriedSchedulesCount).toBe(1);
    expect(assistantGroupCtx.knowledgeBaseContext).toContain("Jasa Web");
    expect(assistantGroupCtx.knowledgeBaseContext).toContain("Rapat Sprint Tim");
    expect(assistantGroupCtx.knowledgeBaseContext).toContain("[TERISI]");
    expect(assistantGroupCtx.knowledgeBaseContext).not.toContain("Meeting Rahasia Investor");

    const dmCtx = await ContextLoader.loadChatContext(mockOwner, true, { isGroup: false });
    expect(queriedSchedulesCount).toBe(2);
    expect(dmCtx.knowledgeBaseContext).toContain("Meeting Rahasia Investor");
    expect(dmCtx.knowledgeBaseContext).toContain("Rapat Sprint Tim");
  });

  it("PromptEngine.compileSystemPrompt menyisipkan pembatasan kalender untuk grup admin dan panduan kalender grup untuk grup assistant", () => {
    PromptEngine.clearCache();
    const adminGroupPrompt = PromptEngine.compileSystemPrompt({
      persona: "admin",
      businessContext: {
        businessName: "EnBee",
        businessType: "Jasa Teknologi",
        isGroup: true,
      },
    });
    expect(adminGroupPrompt).toContain("PEMBATASAN FITUR JADWAL & GOOGLE CALENDAR DI GRUP");

    const assistantGroupPrompt = PromptEngine.compileSystemPrompt({
      persona: "assistant",
      businessContext: {
        businessName: "EnBee",
        businessType: "Jasa Teknologi",
        isGroup: true,
      },
    });
    expect(assistantGroupPrompt).not.toContain("PEMBATASAN FITUR JADWAL & GOOGLE CALENDAR DI GRUP");
    expect(assistantGroupPrompt).toContain("PANDUAN PENJADWALAN GRUP ASISTEN");

    const dmPrompt = PromptEngine.compileSystemPrompt({
      persona: "assistant",
      businessContext: {
        businessName: "EnBee",
        businessType: "Jasa Teknologi",
        isGroup: false,
      },
    });
    expect(dmPrompt).not.toContain("PEMBATASAN FITUR JADWAL & GOOGLE CALENDAR DI GRUP");
    expect(dmPrompt).not.toContain("PANDUAN PENJADWALAN GRUP ASISTEN");
  });

  it("guardGroupCalendarAiReply mencegat halusinasi Google Calendar / draf / JSON di grup namun meloloskan penolakan sopan", () => {
    const fakeSync = guardGroupCalendarAiReply({
      aiReply: "Baik Tuan Muda, agenda Rapat Internal sudah berhasil disinkronkan ke Google Calendar!",
      ownerSalutation: "Tuan Muda",
    });
    expect(fakeSync.blocked).toBe(true);
    expect(fakeSync.replyText).toContain("dinonaktifkan di dalam grup");
    expect(fakeSync.replyText).toContain("chat pribadi (DM)");

    const fakeDraft = guardGroupCalendarAiReply({
      aiReply: "Berikut draf agenda:\n1. Judul: Rapat\nApakah ingin saya sinkronkan ke Google Calendar? Silakan jawab *Ya*.",
      ownerSalutation: "Tuan Muda",
    });
    expect(fakeDraft.blocked).toBe(true);

    const jsonLeak = guardGroupCalendarAiReply({
      aiReply: 'Siap Tuan Muda.\n```json\n{"schedule":[{"purpose":"Rapat","date":"besok","time":"15:00"}]}\n```',
      ownerSalutation: "Tuan Muda",
    });
    expect(jsonLeak.blocked).toBe(true);
    expect(jsonLeak.replyText).not.toContain('"schedule"');

    const politeRefusal = guardGroupCalendarAiReply({
      aiReply: "Maaf Tuan Muda, fitur Google Calendar dinonaktifkan di dalam grup. Silakan kirim lewat chat pribadi (DM) ya.",
      ownerSalutation: "Tuan Muda",
    });
    expect(politeRefusal.blocked).toBe(false);
  });
});
