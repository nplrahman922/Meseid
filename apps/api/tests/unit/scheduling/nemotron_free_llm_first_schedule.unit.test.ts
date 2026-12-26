import { describe, expect, it } from "bun:test";
import { modelProfilesRegistry } from "../../../src/adapters/ai/eval/model-profiles.registry";
import { PromptEngine } from "../../../src/adapters/ai/prompts/prompt-engine";
import { buildUpcomingCalendarGuide } from "../../../src/adapters/ai/prompts/calendar-reference.helper";
import {
  formatBookingConflictReply,
  formatBookingGuardReply,
  formatBookingPendingReply,
  resolveTargetBookingLanguage,
} from "../../../src/modules/chat/pipeline/booking-reply-formatter.util";
import { guardFakeCustomerBookingReply } from "../../../src/modules/chat/pipeline/customer-booking-intent.helper";
import { ScheduleCustomerBookingHandler } from "../../../src/modules/chat/pipeline/schedule-customer-booking.handler";
import { ScheduleOwnerAiExecutor } from "../../../src/modules/chat/pipeline/schedule-owner-ai.executor";
import type { ChannelOwnerResolution } from "../../../src/modules/chat/pipeline/owner-resolver";
import type { InboundMessageInput } from "../../../src/modules/chat/chat.schema";

const OWNER_ID = "11111111-2222-3333-4444-555555555555";

function makeOwner(bookingConfig?: any): ChannelOwnerResolution {
  return {
    owner_id: OWNER_ID,
    user_id: "99999999-8888-7777-6666-555555555555",
    business_name: "Enbee Studio",
    business_type: "Konsultasi Digital",
    owner_status: "active",
    owner_name: "Fathur",
    owner_phone: "081122334455",
    owner_timezone: "Asia/Makassar",
    assistant_persona_prompt: "Aturan Khusus: Panggil saya Bos.",
    customer_booking_config: bookingConfig,
  };
}

function makePayload(overrides?: Partial<InboundMessageInput>): InboundMessageInput {
  return {
    channel: "whatsapp",
    bot_id: "owner_11111111_2222_3333_4444_555555555555",
    sender_id: "6285246192300",
    sender_name: "Fathur",
    message_type: "text",
    text: "Book consultation tomorrow at 10 AM",
    external_message_id: "msg-llm-first-01",
    is_from_me: false,
    ...overrides,
  };
}

describe("Nemotron Free JSON Mode, Personalisasi Language & LLM-First Scheduling", () => {
  it("TC-NF-01: Profil Nemotron Free aktif dengan strict_json, supportsJsonMode=true, dan maxTokens=64000", () => {
    const p = modelProfilesRegistry.getProfile("nvidia/nemotron-3.5-lightning-free");
    expect(p.tier).toBe("free");
    expect(p.promptStyle).toBe("strict_json");
    expect(p.supportsJsonMode).toBe(true);
    expect(p.stripThinkingTags).toBe(true);
    expect(p.maxTokens).toBe(64000);
  });

  it("TC-NF-02: buildUpcomingCalendarGuide menghasilkan 14 hari tepat & PromptEngine tidak menambah key language ke strict JSON", () => {
    PromptEngine.clearCache();
    const refDate = new Date("2026-11-15T05:00:00Z"); // 13:00 WITA Minggu 15 Nov 2026
    const guide = buildUpcomingCalendarGuide("Asia/Makassar", refDate, 14);
    expect(guide).toContain("2026-11-15 = Minggu (Sun) [Hari Ini / Today / 今日]");
    expect(guide).toContain("2026-11-16 = Senin (Mon) [Besok / Tomorrow / 明日 / 明天 / Sesuk / Enjing]");
    expect(guide).toContain("2026-11-28 =");

    const prompt = PromptEngine.compileSystemPrompt({
      persona: "admin",
      businessContext: {
        businessName: "Enbee Studio",
        businessType: "Digital",
        timezone: "Asia/Makassar",
        responseLanguage: "Bahasa Indonesia",
      },
      modelProfile: modelProfilesRegistry.getProfile("nvidia/nemotron-3.5-lightning-free"),
    });

    expect(prompt).toContain("ATURAN KETAT BAHASA BALASAN (DEFINISI KHUSUS OWNER)");
    expect(prompt).toContain("Bahasa Indonesia");
    expect(prompt).toContain('"action": "create | none"');
    expect(prompt).toContain("sesuk` = besok");
    expect(prompt).not.toContain('"language":');

    const assistantPrompt = PromptEngine.compileSystemPrompt({
      persona: "assistant",
      businessContext: {
        businessName: "Enbee Studio",
        businessType: "Digital",
        timezone: "Asia/Makassar",
        responseLanguage: "Bahasa Indonesia",
      },
      modelProfile: modelProfilesRegistry.getProfile("nvidia/nemotron-3.5-lightning-free"),
    });
    expect(assistantPrompt).toContain("edit_reminder | confirm_pending | cancel_pending");
  });

  it("TC-NF-03: Pengaturan Personalisasi responseLanguage dipatuhi (strict mengunci bahasa, auto mengikuti bahasa pengirim)", () => {
    expect(
      resolveTargetBookingLanguage({
        responseLanguage: "Bahasa Indonesia",
        userMessage: "I want to book tomorrow 10 AM",
      })
    ).toBe("id");

    expect(
      resolveTargetBookingLanguage({
        responseLanguage: "English",
        userMessage: "Mau booking besok jam 10 pagi",
      })
    ).toBe("en");

    expect(
      resolveTargetBookingLanguage({
        responseLanguage: "auto",
        userMessage: "明日午前10時に相談の予約をしたいです",
      })
    ).toBe("ja");

    expect(
      resolveTargetBookingLanguage({
        responseLanguage: "auto",
        userMessage: "我想预约明天上午10点的咨询",
      })
    ).toBe("zh");

    expect(
      resolveTargetBookingLanguage({
        responseLanguage: "auto",
        userMessage: "Can we hop on a call tomorrow at 9:30?",
      })
    ).toBe("en");
  });

  it("TC-NF-04: Formatter pending & bentrok menghasilkan balasan akurat sesuai bahasa", () => {
    const enPending = formatBookingPendingReply({
      lang: "en",
      customerName: "Alex",
      serviceName: "Website Audit",
      startAt: "2026-11-16T02:00:00Z",
      endAt: "2026-11-16T03:00:00Z",
      timeZone: "Asia/Makassar",
    });
    expect(enPending).toContain("pending confirmation");
    expect(enPending).toContain("Website Audit");

    const jaConflict = formatBookingConflictReply({
      lang: "ja",
      slots: [{ startAt: "2026-11-16T04:00:00Z", endAt: "2026-11-16T05:00:00Z", label: "x" }],
      timeZone: "Asia/Makassar",
    });
    expect(jaConflict).toContain("代替時間帯");
  });

  it("TC-NF-05: guardFakeCustomerBookingReply mencegat klaim booking palsu EN/JA/ZH dan merespons sesuai Personalisasi", () => {
    const gEnAuto = guardFakeCustomerBookingReply(
      "Your appointment has been booked and confirmed for tomorrow at 10 AM!",
      true,
      { responseLanguage: "auto", userMessage: "Book tomorrow 10 AM" }
    );
    expect(gEnAuto.blocked).toBe(true);
    expect(gEnAuto.replyText).toContain("not been automatically recorded");

    const gJaStrictId = guardFakeCustomerBookingReply(
      "予約を承りました。明日の午前10時で確定いたします。",
      true,
      { responseLanguage: "Bahasa Indonesia", userMessage: "予約したいです" }
    );
    expect(gJaStrictId.blocked).toBe(true);
    expect(gJaStrictId.replyText).toContain("Mohon maaf kak");

    const gZhOff = guardFakeCustomerBookingReply(
      "预约成功！明天上午10点。",
      false,
      { responseLanguage: "auto", userMessage: "我想预约明天" }
    );
    expect(gZhOff.blocked).toBe(true);
    expect(gZhOff.replyText).toContain("暂未开启");
    expect(formatBookingGuardReply("en", false)).toContain("currently disabled");
  });

  it("TC-NF-06: ScheduleCustomerBookingHandler.handleAiScheduleFallback memformat bahasa mengikuti responseLanguage", async () => {
    let notifiedTitle = "";
    const mockTx: any = async () => [];

    const resJa = await ScheduleCustomerBookingHandler.handleAiScheduleFallback(
      makeOwner({ enabled: true, notify_owner: true, notify_channel: "whatsapp" }),
      makePayload({ text: "明日午前10時に相談の予約をしたいです" }),
      "明日午前10時に相談の予約をしたいです",
      {
        action: "create",
        title: "Konsultasi Digital",
        start_at: "2026-11-16T10:00:00+08:00",
        end_at: "2026-11-16T11:00:00+08:00",
      },
      {
        responseLanguage: "auto",
        txRunner: async (fn) => await fn(mockTx),
        availabilityChecker: async () => ({ available: true }),
        notifyOwner: async (p) => {
          notifiedTitle = p.booking.serviceName;
          return { sentCount: 1 };
        },
      }
    );

    expect(resJa.handled).toBe(true);
    expect(notifiedTitle).toBe("Konsultasi Digital");
    expect(resJa.replyText).toContain("承認待ち");

    const resStrictId = await ScheduleCustomerBookingHandler.handleAiScheduleFallback(
      makeOwner({ enabled: true, notify_owner: false }),
      makePayload({ text: "I want to book tomorrow 10 AM" }),
      "I want to book tomorrow 10 AM",
      {
        action: "create",
        title: "Consultation",
        start_at: "2026-11-16T10:00:00+08:00",
      },
      {
        responseLanguage: "Bahasa Indonesia",
        txRunner: async (fn) => await fn(mockTx),
        availabilityChecker: async () => ({ available: true }),
        notifyOwner: async () => ({ sentCount: 0 }),
      }
    );

    expect(resStrictId.handled).toBe(true);
    expect(resStrictId.replyText).toContain("Permintaan janji temu kakak telah kami catat");
  });

  it("TC-NF-07: ScheduleOwnerAiExecutor meneruskan create/intercept & mengabaikan action none", async () => {
    const resNone = await ScheduleOwnerAiExecutor.execute({
      owner: makeOwner(),
      aiReply: "Siap Bos, pengeluaran bahan baku Rp 250.000 sudah dicatat.",
      userMessage: "Tadi jam 10 saya beli bahan baku 250rb",
      aiSchedule: { action: "none" },
    });
    expect(resNone.handled).toBe(false);
    expect(resNone.replyText).toContain("Rp 250.000");
  });
});
