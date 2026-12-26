import { describe, expect, it } from "bun:test";
import { parseExplicitDurationMinutes } from "../../../src/modules/chat/pipeline/schedule-duration.parser";
import { ScheduleTimeParser } from "../../../src/modules/chat/pipeline/schedule-time.parser";
import { extractScheduleFromAiProse } from "../../../src/modules/chat/pipeline/schedule-draft-prose.parser";
import { reconcileScheduleCandidate } from "../../../src/modules/chat/pipeline/schedule-hallucination.interceptor";
import { ScheduleCustomerBookingHandler } from "../../../src/modules/chat/pipeline/schedule-customer-booking.handler";
import type { ChannelOwnerResolution } from "../../../src/modules/chat/pipeline/owner-resolver";
import type { InboundMessageInput } from "../../../src/modules/chat/chat.schema";

function makeCustomerBookingDeps(available = true) {
  let insertedEndIso = "";
  let capturedConflictDuration = 0;

  const owner: ChannelOwnerResolution = {
    owner_id: "11111111-2222-3333-4444-555555555555",
    user_id: "99999999-8888-7777-6666-555555555555",
    business_name: "Enbee Studio",
    business_type: "Konsultasi",
    owner_status: "active",
    owner_name: "EnBee",
    owner_phone: "081385266775",
    owner_timezone: "Asia/Makassar",
    customer_booking_config: { enabled: true },
  };

  const payload: InboundMessageInput = {
    channel: "whatsapp",
    bot_id: "6281522849183",
    sender_id: "628999999999",
    sender_name: "Customer",
    message_type: "text",
    text: "",
    external_message_id: "msg-cust-dur-01",
    is_from_me: false,
  };

  return {
    owner,
    payload,
    getInsertedEndIso: () => insertedEndIso,
    getCapturedConflictDuration: () => capturedConflictDuration,
    deps: {
      txRunner: async <T>(fn: (tx: any) => Promise<T>) =>
        await fn(((_s: TemplateStringsArray, ...vals: any[]) => {
          insertedEndIso = String(vals[5] || "");
          return [];
        }) as any),
      availabilityChecker: async () => ({ available }),
      slotFinder: async (_tx: any, _oid: string, _start: Date, durMin: number) => {
        capturedConflictDuration = durMin;
        return [{ startAt: "2026-11-18T03:00:00.000Z", endAt: "2026-11-18T05:00:00.000Z" }];
      },
      notifyOwner: async () => {},
      replyTranslator: async ({ baseReply }: { baseReply: string }) => baseReply,
    },
  };
}

describe("Flexible Schedule Duration & 12-Language Time Range Resolution", () => {
  it("TC-DUR-01: Defaults to 60 minutes when neither end time nor duration is stated", () => {
    const ref = new Date("2026-11-17T02:00:00.000Z"); // 10:00 WITA
    const parsed = ScheduleTimeParser.parseDateTimeRange("Jadwalkan meeting besok jam 10", ref, "Asia/Makassar");
    expect(parsed).not.toBeNull();
    expect(parsed?.startAt).toBe("2026-11-18T02:00:00.000Z");
    expect(parsed?.endAt).toBe("2026-11-18T03:00:00.000Z");
    expect(parsed?.hasExplicitDurationOrRange).toBe(false);
  });

  it("TC-DUR-02: Resolves Indonesian clock ranges & ignores reminder offset collision (real 10:37-10:38 WITA cases)", () => {
    const ref = new Date("2026-11-17T02:37:00.000Z"); // 10:37 WITA

    const caseMorningSpelled = ScheduleTimeParser.parseDateTimeRange(
      "Waktunya, waktu rentang meetingnya itu dua jam, bukan satu jam ya. Nah dimulai dari jam satu, selesainya berarti jam tiga.",
      ref,
      "Asia/Makassar"
    );
    expect(caseMorningSpelled?.startAt).toBe("2026-11-17T05:00:00.000Z"); // 13:00 WITA
    expect(caseMorningSpelled?.endAt).toBe("2026-11-17T07:00:00.000Z"); // 15:00 WITA
    expect(caseMorningSpelled?.durationMinutes).toBe(120);

    const caseWithReminder = ScheduleTimeParser.parseDateTimeRange(
      "Oke, acaranya tes-tes aja. Waktunya itu jam 2 siang sampai jam 4 siang dengan pengingat berupa 20 menit sebelum acara.",
      ref,
      "Asia/Makassar"
    );
    expect(caseWithReminder?.startAt).toBe("2026-11-17T06:00:00.000Z"); // 14:00 WITA
    expect(caseWithReminder?.endAt).toBe("2026-11-17T08:00:00.000Z"); // 16:00 WITA
    expect(caseWithReminder?.durationMinutes).toBe(120);
  });

  it("TC-DUR-03: Supports relative start offsets combined with custom duration, midnight wraparound, and negation", () => {
    const ref = new Date("2026-11-17T02:35:00.000Z");
    const relHalf = ScheduleTimeParser.parseDateTimeRange(
      "Meeting tiga jam lagi selama setengah jam",
      ref,
      "Asia/Makassar"
    );
    expect(relHalf?.startAt).toBe("2026-11-17T05:35:00.000Z");
    expect(relHalf?.endAt).toBe("2026-11-17T06:05:00.000Z");
    expect(relHalf?.durationMinutes).toBe(30);

    const midnightWrap = ScheduleTimeParser.parseDateTimeRange(
      "Maintenance server hari ini jam 23.00 sampai 01.00",
      ref,
      "Asia/Makassar"
    );
    expect(midnightWrap?.startAt).toBe("2026-11-17T15:00:00.000Z");
    expect(midnightWrap?.endAt).toBe("2026-11-17T17:00:00.000Z");
    expect(midnightWrap?.durationMinutes).toBe(120);

    expect(parseExplicitDurationMinutes("buat waktu meetingnya aku mau dua jam bukan satu jam ya.")).toBe(120);
    expect(parseExplicitDurationMinutes("meeting sekitar 2-3 jam jam 10")).toBe(180);
  });

  it("TC-DUR-04: Preserves full time range in draft prose parser & reconciles LLM 60-minute fallback", () => {
    const aiDraft =
      "Halo Tuan Muda EnBee, berikut draf agenda Anda:\n• Acara: Tes Tes Aja\n• Waktu: Selasa, 17 Nov 2026, 13.35 - 15.35 Asia/Singapore\n\nKetik Ya untuk konfirmasi.";
    const prose = extractScheduleFromAiProse(aiDraft, "ubah jadi 2 jam", "Asia/Makassar", new Date("2026-11-17T02:36:00Z"));
    expect(prose?.startAt).toBe("2026-11-17T05:35:00.000Z");
    expect(prose?.endAt).toBe("2026-11-17T07:35:00.000Z");

    const fixedEdit = reconcileScheduleCandidate({
      aiSchedule: {
        action: "create",
        title: "Tes Tes Aja",
        start_at: "2026-11-17T13:35:00+08:00",
        end_at: "2026-11-17T14:35:00+08:00",
      },
      userMessage: "buat waktu meetingnya aku mau dua jam bukan satu jam ya.",
      timeZone: "Asia/Makassar",
      referenceDate: new Date("2026-11-17T02:36:00Z"),
    });
    expect(fixedEdit?.startAt).toBe("2026-11-17T05:35:00.000Z");
    expect(fixedEdit?.endAt).toBe("2026-11-17T07:35:00.000Z");

    // Non-schedule inquiry must NOT trigger draft creation
    const inquiry = reconcileScheduleCandidate({
      hasHallucination: false,
      aiSchedule: null,
      userMessage: "Kemarin rapat jam 2 siang bahas apa?",
      timeZone: "Asia/Makassar",
    });
    expect(inquiry).toBeUndefined();
  });

  it("TC-DUR-05: Parses explicit durations & time ranges across all 12 supported languages", () => {
    const ref = new Date("2026-11-17T02:00:00.000Z");
    const cases: Array<{ lang: string; durationMsg: string; expectedDurMin: number; rangeMsg: string; expectedRangeMin: number }> = [
      { lang: "id", durationMsg: "Jadwalkan rapat jam 14:00 selama setengah jam", expectedDurMin: 30, rangeMsg: "rapat jam 14.00 sampai 16.00", expectedRangeMin: 120 },
      { lang: "en", durationMsg: "Schedule meeting at 14:00 for 2 hours", expectedDurMin: 120, rangeMsg: "Meeting from 14:00 to 16:30", expectedRangeMin: 150 },
      { lang: "zh", durationMsg: "明天14:00开会半小时", expectedDurMin: 30, rangeMsg: "明天下午2点到4点开会", expectedRangeMin: 120 },
      { lang: "ja", durationMsg: "明日14:00から2時間会議", expectedDurMin: 120, rangeMsg: "明日14時から16時会議", expectedRangeMin: 120 },
      { lang: "ko", durationMsg: "내일 14:00 회의 2시간", expectedDurMin: 120, rangeMsg: "내일 14시부터 16시까지 회의", expectedRangeMin: 120 },
      { lang: "ar", durationMsg: "اجتماع الساعة 14:00 لمدة ساعتين", expectedDurMin: 120, rangeMsg: "اجتماع من 14:00 إلى 16:00", expectedRangeMin: 120 },
      { lang: "hi", durationMsg: "कल 14:00 बजे 2 घंटे की मीटिंग", expectedDurMin: 120, rangeMsg: "मीटिंग 14:00 से 16:00 तक", expectedRangeMin: 120 },
      { lang: "es", durationMsg: "Reunión a las 14:00 durante media hora", expectedDurMin: 30, rangeMsg: "Reunión de 14:00 a 16:00", expectedRangeMin: 120 },
      { lang: "fr", durationMsg: "Réunion à 14:00 pour une demi-heure", expectedDurMin: 30, rangeMsg: "Réunion de 14:00 à 16:00", expectedRangeMin: 120 },
      { lang: "de", durationMsg: "Treffen um 14:00 für eine halbe Stunde", expectedDurMin: 30, rangeMsg: "Treffen von 14:00 bis 16:00", expectedRangeMin: 120 },
      { lang: "pt", durationMsg: "Reunião às 14:00 por meia hora", expectedDurMin: 30, rangeMsg: "Reunião das 14:00 às 16:00", expectedRangeMin: 120 },
      { lang: "ru", durationMsg: "Встреча в 14:00 на полчаса", expectedDurMin: 30, rangeMsg: "Встреча с 14:00 до 16:00", expectedRangeMin: 120 },
    ];

    for (const c of cases) {
      const durRes = ScheduleTimeParser.parseDateTimeRange(c.durationMsg, ref, "Asia/Makassar");
      expect({ lang: c.lang, dur: durRes?.durationMinutes }).toEqual({
        lang: c.lang,
        dur: c.expectedDurMin,
      });

      const rangeRes = ScheduleTimeParser.parseDateTimeRange(c.rangeMsg, ref, "Asia/Makassar");
      expect({ lang: c.lang, range: rangeRes?.durationMinutes }).toEqual({
        lang: c.lang,
        range: c.expectedRangeMin,
      });
    }
  });

  it("TC-DUR-06: Customer booking honors custom duration for DB persistence & conflict slot search", async () => {
    const ok = makeCustomerBookingDeps(true);
    const resOk = await ScheduleCustomerBookingHandler.handleAiScheduleFallback(
      ok.owner,
      ok.payload,
      "Забронировать консультацию завтра в 14:00 на полчаса",
      {
        action: "create",
        title: "Konsultasi",
        start_at: "2026-11-18T14:00:00+08:00",
        end_at: "2026-11-18T15:00:00+08:00", // simulasi LLM lupa 30 menit
      },
      ok.deps
    );
    expect(resOk.handled).toBe(true);
    expect(ok.getInsertedEndIso()).toBe("2026-11-18T06:30:00.000Z"); // 14:30 WITA

    const busy = makeCustomerBookingDeps(false);
    await ScheduleCustomerBookingHandler.handleAiScheduleFallback(
      busy.owner,
      busy.payload,
      "Booking konsultasi besok jam 10 selama 2 jam",
      {
        action: "create",
        title: "Konsultasi",
        start_at: "2026-11-18T10:00:00+08:00",
      },
      busy.deps
    );
    expect(busy.getCapturedConflictDuration()).toBe(120);
  });
});
