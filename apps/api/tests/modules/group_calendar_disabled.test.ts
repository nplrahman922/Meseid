import { afterEach, describe, expect, it, spyOn } from "bun:test";
import * as dbClient from "../../src/db/client";
import { PromptEngine } from "../../src/adapters/ai/prompts/prompt-engine";
import { BookkeepingPersister } from "../../src/modules/chat/pipeline/bookkeeping-persister";
import { ChatPersister } from "../../src/modules/chat/pipeline/chat-persister";
import { ContextLoader } from "../../src/modules/chat/pipeline/context-loader";
import { ReplyFinalizer } from "../../src/modules/chat/pipeline/reply-finalizer";
import { ScheduleCustomerBookingHandler } from "../../src/modules/chat/pipeline/schedule-customer-booking.handler";
import {
  canProcessScheduleInChat,
  guardGroupCalendarAiReply,
} from "../../src/modules/chat/pipeline/schedule-group-guard.helper";
import { ScheduleOwnerAiExecutor } from "../../src/modules/chat/pipeline/schedule-owner-ai.executor";
import type { ChannelOwnerResolution } from "../../src/modules/chat/pipeline/owner-resolver";
import type { InboundMessageInput } from "../../src/modules/chat/chat.schema";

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

describe("Group Google Calendar Disabled Guard", () => {
  it("canProcessScheduleInChat menonaktifkan seluruh alur jadwal saat isGroup=true", () => {
    expect(canProcessScheduleInChat(true)).toBe(false);
    expect(canProcessScheduleInChat(false)).toBe(true);
  });

  it("ReplyFinalizer.finalizeAndPersist mengabaikan executor jadwal & booking saat isGroup=true (termasuk verified owner)", async () => {
    const ownerExecSpy = spyOn(ScheduleOwnerAiExecutor, "execute");
    const bookingSpy = spyOn(ScheduleCustomerBookingHandler, "handleAiScheduleFallback");
    const persistBookSpy = spyOn(BookkeepingPersister, "persistTransactions").mockResolvedValue(0);
    const saveTurnSpy = spyOn(ChatPersister, "persistAssistantResponse").mockResolvedValue(undefined);
    spies.push(ownerExecSpy, bookingSpy, persistBookSpy, saveTurnSpy);

    const waGroupPayload: InboundMessageInput = {
      channel: "whatsapp",
      bot_id: "owner_ce24e317_125f_46b5_9b19_2ebcd3b4827d",
      external_message_id: "msg-grp-1",
      sender_id: "6281385266775@s.whatsapp.net",
      sender_name: "EnBee",
      chat_id: "12036399999999@g.us",
      chat_type: "group",
      message_type: "text",
      text: "Jadwalkan rapat penting 1 jam kedepan",
      timestamp: Math.floor(Date.now() / 1000),
    };

    const resOwnerGroup = await ReplyFinalizer.finalizeAndPersist({
      owner: mockOwner,
      payload: waGroupPayload,
      isOwner: true,
      isGroup: true,
      persona: "assistant",
      userMessage: waGroupPayload.text!,
      rawReply: "Fitur Google Calendar tidak aktif di dalam grup.",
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
    expect(resOwnerGroup.reply_text).toContain("grup");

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

    await ReplyFinalizer.finalizeAndPersist({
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

    expect(ownerExecSpy).not.toHaveBeenCalled();
    expect(bookingSpy).not.toHaveBeenCalled();
  });

  it("ContextLoader.loadChatContext dengan isGroup=true tidak mengquery schedules dan tidak membocorkan jadwal 14 hari", async () => {
    let queriedSchedulesTable = false;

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
            queriedSchedulesTable = true;
            return [
              {
                title: "Meeting Rahasia Investor",
                start_at: new Date("2026-11-15T09:00:00Z"),
                end_at: new Date("2026-11-15T10:00:00Z"),
              },
            ];
          }
          return [];
        };
        return await fn(fakeTx);
      }
    );
    spies.push(dbSpy);

    const groupCtx = await ContextLoader.loadChatContext(mockOwner, true, { isGroup: true });
    expect(queriedSchedulesTable).toBe(false);
    expect(groupCtx.defaultReminderLabel).toBeUndefined();
    expect(groupCtx.knowledgeBaseContext).toContain("Jasa Web");
    expect(groupCtx.knowledgeBaseContext).not.toContain("JADWAL TERKONFIRMASI");
    expect(groupCtx.knowledgeBaseContext).not.toContain("Meeting Rahasia Investor");

    const dmCtx = await ContextLoader.loadChatContext(mockOwner, true, { isGroup: false });
    expect(queriedSchedulesTable).toBe(true);
    expect(dmCtx.knowledgeBaseContext).toContain("JADWAL TERKONFIRMASI");
    expect(dmCtx.knowledgeBaseContext).toContain("Meeting Rahasia Investor");
  });

  it("PromptEngine.compileSystemPrompt menyisipkan pembatasan Google Calendar saat isGroup=true", () => {
    PromptEngine.clearCache();
    const groupPrompt = PromptEngine.compileSystemPrompt({
      persona: "assistant",
      businessContext: {
        businessName: "EnBee",
        businessType: "Jasa Teknologi",
        isGroup: true,
      },
    });
    expect(groupPrompt).toContain("PEMBATASAN FITUR JADWAL & GOOGLE CALENDAR DI GRUP");
    expect(groupPrompt).toContain("chat pribadi (DM)");

    const dmPrompt = PromptEngine.compileSystemPrompt({
      persona: "assistant",
      businessContext: {
        businessName: "EnBee",
        businessType: "Jasa Teknologi",
        isGroup: false,
      },
    });
    expect(dmPrompt).not.toContain("PEMBATASAN FITUR JADWAL & GOOGLE CALENDAR DI GRUP");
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
