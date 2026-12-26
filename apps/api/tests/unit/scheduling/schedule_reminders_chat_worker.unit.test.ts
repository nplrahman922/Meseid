import { describe, expect, it } from "bun:test";
import { resolveOwnerSalutation } from "../../../src/modules/chat/pipeline/owner-salutation.resolver";
import { ScheduleReminderParser } from "../../../src/modules/chat/pipeline/schedule-reminder.parser";
import { ScheduleTimeParser } from "../../../src/modules/chat/pipeline/schedule-time.parser";
import {
  buildConfirmedScheduleReply,
  buildDraftScheduleReply,
  formatReminderSummaryLine,
} from "../../../src/modules/chat/pipeline/schedule-reply-template.util";
import {
  buildReminderDispatchText,
  dispatchDueRemindersTx,
} from "../../../src/modules/owner/jadwal/workers/dispatch-due-reminders.job";
import { resolveReminderTargetsAction } from "../../../src/modules/owner/jadwal/actions/resolve-reminder-targets.action";

describe("Schedule Reminders — Salutation, Chat Templates, Worker Dispatch & Security", () => {
  const ownerId = "22222222-2222-2222-2222-222222222222";

  it("TC-SAL-01..04: Resolves per-owner salutation from Persona Bot -> owner_name -> fallback", () => {
    expect(
      resolveOwnerSalutation({
        assistantPersonaPrompt: "Kamu adalah asisten internal. Aturan Khusus: Panggil Bos dengan sebutan Raja Sang Maharaja.",
        ownerName: "Budi",
      })
    ).toBe("Raja Sang Maharaja");

    expect(
      resolveOwnerSalutation({
        assistantPersonaPrompt: 'Aturan Khusus: selalu gunakan sapaan hormat "Tuan Muda".',
        ownerName: null,
      })
    ).toBe("Tuan Muda");

    expect(
      resolveOwnerSalutation({
        assistantPersonaPrompt: "Gaya Bicara: Solutif, Sigap.",
        ownerName: "Pak Rahman",
      })
    ).toBe("Pak Rahman");

    expect(resolveOwnerSalutation({ assistantPersonaPrompt: null, ownerName: null })).toBe("Bos");
  });

  it("TC-CHAT-01..04: Parses chat reminder overrides cleanly, keeps title clean, and builds owner-personalized templates", () => {
    const cleanCreate = ScheduleTimeParser.parseDateTimeRange(
      "Jadwalkan rapat vendor besok jam 16.00 ingatkan 20 menit sebelumnya",
      new Date("2026-11-14T08:00:00+08:00"),
      "Asia/Makassar"
    );
    expect(cleanCreate).not.toBeNull();
    expect(cleanCreate!.extractedTitle?.toLowerCase()).toBe("rapat vendor");

    const parsedOverride = ScheduleReminderParser.parseFromCreateText(
      "Jadwalkan rapat vendor besok jam 16.00 ingatkan 20 menit sebelumnya"
    );
    expect(parsedOverride.hasExplicitReminder).toBe(true);
    expect(parsedOverride.leadMinutes).toEqual([20]);

    const draftReply = buildDraftScheduleReply({
      salutation: "Tuan Muda",
      title: "Rapat Vendor",
      startAt: "2026-11-15T08:00:00Z",
      endAt: "2026-11-15T09:00:00Z",
      timeZone: "Asia/Makassar",
      reminderSummary: formatReminderSummaryLine({ leadMinutes: [10], notifyOnStart: true, isCustomOverride: false }),
    });
    expect(draftReply).toContain("Halo Tuan Muda");
    expect(draftReply).not.toContain("Halo Bos");
    expect(draftReply).toContain("10 menit sebelumnya (Default) + tepat jam mulai");
    expect(draftReply).toContain("WITA");

    const tightSummary = formatReminderSummaryLine({
      leadMinutes: [15],
      notifyOnStart: true,
      isCustomOverride: false,
      startAtIso: "2026-11-14T06:30:00Z",
      now: new Date("2026-11-14T06:15:00Z"),
    });
    const confirmedTight = buildConfirmedScheduleReply({
      salutation: "Tuan Muda",
      title: "Meet Mepet",
      startAt: "2026-11-14T06:30:00Z",
      endAt: "2026-11-14T07:30:00Z",
      timeZone: "Asia/Makassar",
      reminderSummary: tightSummary,
      googleSynced: true,
    });
    expect(confirmedTight).toContain("Siap Tuan Muda");
    expect(confirmedTight).toContain("dilewati karena waktu mepet");
    expect(confirmedTight).toContain("tepat jam mulai");
  });

  it("TC-WRK-01 & TC-WRK-02: Dispatches pre-event & start-time messages with per-owner salutation and owner_<id> WA session (never default)", async () => {
    const startMsg = buildReminderDispatchText({
      reminder_id: "r0",
      owner_id: ownerId,
      schedule_id: "s1",
      channel: "whatsapp",
      recipient: "628111222333",
      lead_minutes: 0,
      title: "Meet A",
      start_at: "2026-11-14T06:30:00Z",
      end_at: "2026-11-14T07:30:00Z",
      owner_name: "Pak Rahman",
      owner_timezone: "Asia/Makassar",
      assistant_persona_prompt: "Aturan Khusus: Panggil Bos dengan sebutan Raja.",
    });
    expect(startMsg).toContain("🚀 *Jadwal Dimulai Sekarang*");
    expect(startMsg).toContain("Halo Raja");
    expect(startMsg).not.toContain("Halo Bos");
    expect(startMsg).toContain("14.30");
    expect(startMsg).toContain("WITA");

    const preMsg = buildReminderDispatchText({
      reminder_id: "r20",
      owner_id: ownerId,
      schedule_id: "s1",
      channel: "whatsapp",
      recipient: "628111222333",
      lead_minutes: 20,
      title: "Meet A",
      start_at: "2026-11-14T06:30:00Z",
      end_at: "2026-11-14T07:30:00Z",
      owner_name: "Pak Rahman",
      owner_timezone: "Asia/Makassar",
      assistant_persona_prompt: null,
    });
    expect(preMsg).toContain("⏰ *Pengingat Jadwal (20 menit lagi)*");
    expect(preMsg).toContain("Halo Pak Rahman");

    const sentPayloads: any[] = [];
    const statusUpdates: any[] = [];
    const tx: any = async (strings: TemplateStringsArray, ...values: any[]) => {
      const sql = strings.join(" ? ").replace(/\s+/g, " ").trim();
      if (sql.includes("WITH due AS")) {
        return [
          {
            reminder_id: "r0",
            owner_id: ownerId,
            schedule_id: "s1",
            channel: "whatsapp",
            recipient: "628111222333",
            lead_minutes: 0,
            title: "Meet A",
            start_at: "2026-11-14T06:30:00Z",
            end_at: "2026-11-14T07:30:00Z",
            owner_name: "Pak Rahman",
            owner_timezone: "Asia/Makassar",
            assistant_persona_prompt: null,
          },
        ];
      }
      if (sql.includes("FROM channel_connections")) {
        return [{ external_account_id: "628111222333", session_ref: null, status: "connected" }];
      }
      if (sql.includes("UPDATE reminders SET status = 'sent'")) {
        statusUpdates.push({ status: "sent", id: values[0] });
        return [];
      }
      return [];
    };

    const res = await dispatchDueRemindersTx(tx, {
      fetchFn: (async (_url: any, init: any) => {
        sentPayloads.push(JSON.parse(String(init?.body)));
        return new Response(JSON.stringify({ success: true }), { status: 200 });
      }) as any,
    });

    expect(res.sent).toBe(1);
    expect(sentPayloads[0].session_id).toBe(`owner_${ownerId.replace(/-/g, "_")}`);
    expect(sentPayloads[0].session_id).not.toBe("default");
    expect(statusUpdates[0]).toEqual({ status: "sent", id: "r0" });
  });

  it("TC-WRK-03 & TC-WRK-05: Fails closed when channel is disconnected & resolves WhatsApp/Telegram targets strictly by owner", async () => {
    const statusUpdates: any[] = [];
    const txDisconnected: any = async (strings: TemplateStringsArray, ...values: any[]) => {
      const sql = strings.join(" ? ").replace(/\s+/g, " ").trim();
      if (sql.includes("WITH due AS")) {
        return [
          {
            reminder_id: "r-fail",
            owner_id: ownerId,
            schedule_id: "s1",
            channel: "whatsapp",
            recipient: "628111222333",
            lead_minutes: 10,
            title: "Meet Fail",
            start_at: "2026-11-14T06:30:00Z",
            end_at: "2026-11-14T07:30:00Z",
            owner_name: "Pak Rahman",
            owner_timezone: "Asia/Makassar",
            assistant_persona_prompt: null,
          },
        ];
      }
      if (sql.includes("FROM channel_connections")) return [];
      if (sql.includes("UPDATE reminders SET status = 'failed'")) {
        statusUpdates.push({ status: "failed", err: values[0], id: values[1] });
        return [];
      }
      return [];
    };

    let fetchCalled = false;
    const failRes = await dispatchDueRemindersTx(txDisconnected, {
      fetchFn: (async () => {
        fetchCalled = true;
        return new Response("ok");
      }) as any,
    });
    expect(fetchCalled).toBe(false);
    expect(failRes.failed).toBe(1);
    expect(statusUpdates[0]?.status).toBe("failed");

    const txBoth: any = async (strings: TemplateStringsArray) => {
      const sql = strings.join(" ? ").replace(/\s+/g, " ").trim();
      if (sql.includes("SELECT phone FROM owners")) return [{ phone: "081234567890" }];
      if (sql.includes("SELECT allowed_contacts FROM bot_configs")) return [{ allowed_contacts: ["998877665"] }];
      if (sql.includes("FROM channel_connections")) {
        return [
          { channel: "whatsapp", external_account_id: "6281234567890", session_ref: null, status: "connected" },
          { channel: "telegram", external_account_id: "tg-bot-123", session_ref: null, status: "connected" },
        ];
      }
      return [];
    };

    const resolvedBoth = await resolveReminderTargetsAction(txBoth, ownerId, "both");
    expect(resolvedBoth.targets).toHaveLength(2);
    expect(resolvedBoth.targets[0]?.recipient).toBe("6281234567890");
    expect(resolvedBoth.targets[1]?.recipient).toBe("998877665");
  });
});
