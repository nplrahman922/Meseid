import { describe, expect, it } from "bun:test";
import { checkScheduleAvailabilityAction } from "../../../src/modules/owner/jadwal/actions/check-schedule-availability.action";
import { resolveScheduleOriginTargets } from "../../../src/modules/owner/jadwal/actions/resolve-schedule-origin-targets.helper";
import { syncScheduleRemindersAction } from "../../../src/modules/owner/jadwal/actions/sync-schedule-reminders.action";
import {
  buildReminderDispatchText,
  type ClaimedDueReminderRow,
} from "../../../src/modules/owner/jadwal/workers/dispatch-due-reminders.job";
import { parseExplicitDurationMinutes } from "../../../src/modules/chat/pipeline/schedule-duration.parser";

describe("Fix #3 Opsi B: Privasi Kalender & Routing Reminder Grup vs DM", () => {
  it("TC-OPB-07: checkScheduleAvailabilityAction menyamarkan judul agenda pribadi Owner saat bentrok dilihat dari Grup", async () => {
    const fakeTx: any = async () => [
      {
        id: "sched-private-1",
        title: "Meeting Rahasia Akuisisi",
        origin_chat_id: null,
      },
    ];

    const fromGroup = await checkScheduleAvailabilityAction(
      fakeTx,
      "owner-1",
      "2026-11-18T10:00:00Z",
      "2026-11-18T11:00:00Z",
      { viewerGroupChatId: "120363999@g.us" }
    );
    expect(fromGroup.available).toBe(false);
    expect(fromGroup.conflictTitle).toBe("Agenda lain di kalender");

    const fromDm = await checkScheduleAvailabilityAction(
      fakeTx,
      "owner-1",
      "2026-11-18T10:00:00Z",
      "2026-11-18T11:00:00Z"
    );
    expect(fromDm.conflictTitle).toBe("Meeting Rahasia Akuisisi");
  });

  it("TC-OPB-09, TC-OPB-10, TC-OPB-11: resolveScheduleOriginTargets mengarahkan reminder grup ke grup asal dan DM ke nomor Owner", async () => {
    const ownerId = "ce24e317-125f-46b5-9b19-2ebcd3b4827d";
    const fakeTx: any = async (strings: TemplateStringsArray, ...vals: any[]) => {
      const sql = strings.join(" ? ").replace(/\s+/g, " ");
      if (sql.includes("FROM channel_connections")) {
        const allConns = [
          {
            channel: "whatsapp",
            external_account_id: "6281522849183",
            session_ref: "owner_ce24e317_125f_46b5_9b19_2ebcd3b4827d",
            status: "connected",
          },
          {
            channel: "telegram",
            external_account_id: "88776655",
            session_ref: null,
            status: "connected",
          },
        ];
        if (sql.includes("AND channel =")) {
          const reqChannel = vals[1];
          return allConns.filter((c) => c.channel === reqChannel);
        }
        return allConns;
      }
      if (sql.includes("FROM owners")) return [{ phone: "081385266775" }];
      if (sql.includes("FROM bot_configs")) return [{ allowed_contacts: [] }];
      if (sql.includes("FROM channel_access_rules")) return [];
      return [];
    };

    const waGroupTargets = await resolveScheduleOriginTargets(
      fakeTx,
      ownerId,
      { origin_channel: "whatsapp", origin_chat_id: "120363999@g.us", origin_chat_type: "group" },
      "auto"
    );
    expect(waGroupTargets).toEqual([
      {
        channel: "whatsapp",
        recipient: "120363999@g.us",
        sessionId: "owner_ce24e317_125f_46b5_9b19_2ebcd3b4827d",
      },
    ]);

    const tgGroupTargets = await resolveScheduleOriginTargets(
      fakeTx,
      ownerId,
      { origin_channel: "telegram", origin_chat_id: "-10099887766", origin_chat_type: "group" },
      "auto"
    );
    expect(tgGroupTargets).toEqual([
      {
        channel: "telegram",
        recipient: "-10099887766",
        botId: "88776655",
      },
    ]);

    const privateTargets = await resolveScheduleOriginTargets(
      fakeTx,
      ownerId,
      { origin_channel: "whatsapp", origin_chat_id: "6281385266775", origin_chat_type: "private" },
      "whatsapp"
    );
    expect(privateTargets).toEqual([
      {
        channel: "whatsapp",
        recipient: "6281385266775",
        sessionId: "owner_ce24e317_125f_46b5_9b19_2ebcd3b4827d",
      },
    ]);
  });

  it("TC-OPB-08: syncScheduleRemindersAction mempertahankan recipient grup saat edit_reminder pada jadwal grup", async () => {
    const ownerId = "ce24e317-125f-46b5-9b19-2ebcd3b4827d";
    const scheduleId = "11111111-1111-1111-1111-111111111111";
    const insertedRecipients: string[] = [];

    const fakeTx: any = async (strings: TemplateStringsArray, ...vals: any[]) => {
      const sql = strings.join(" ? ").replace(/\s+/g, " ");
      if (sql.includes("FROM schedules")) {
        return [
          {
            id: scheduleId,
            status: "confirmed",
            start_at: new Date("2026-11-20T09:00:00Z"),
            reminder_minutes_override: [30],
            notify_on_start_override: false,
            origin_channel: "whatsapp",
            origin_chat_id: "120363888@g.us",
            origin_chat_type: "group",
          },
        ];
      }
      if (sql.includes("FROM bot_configs")) {
        return [{ schedule_reminder_config: { enabled: true, lead_minutes: [10], notify_on_start: true } }];
      }
      if (sql.includes("FROM channel_connections")) {
        return [{ channel: "whatsapp", external_account_id: "6281522849183", session_ref: null, status: "connected" }];
      }
      if (sql.includes("FROM reminders") && sql.includes("SELECT")) {
        return [];
      }
      if (sql.includes("INSERT INTO reminders")) {
        insertedRecipients.push(String(vals[3]));
        return [];
      }
      return [];
    };

    const res = await syncScheduleRemindersAction(fakeTx, ownerId, scheduleId, {
      now: new Date("2026-11-18T00:00:00Z"),
    });
    expect(res.scheduledCount).toBe(1);
    expect(insertedRecipients).toEqual(["120363888@g.us"]);
  });

  it("TC-OPB-12 & TC-OPB-14b: buildReminderDispatchText adaptif (Grup vs DM) & durasi bahasa asing di grup tetap akurat", () => {
    const baseRow: ClaimedDueReminderRow = {
      reminder_id: "rem-1",
      owner_id: "owner-1",
      schedule_id: "sched-1",
      channel: "whatsapp",
      recipient: "120363999@g.us",
      lead_minutes: 10,
      title: "Sprint Planning",
      start_at: "2026-11-18T02:00:00Z",
      end_at: "2026-11-18T03:00:00Z",
      owner_name: "Naufal",
      owner_timezone: "Asia/Makassar",
      assistant_persona_prompt: 'Panggil saya "Tuan Muda"',
      origin_chat_type: "group",
      created_by_name: "Zharif Aziz",
    };

    const groupText = buildReminderDispatchText(baseRow);
    expect(groupText).toContain("Halo Tim");
    expect(groupText).toContain("Dijadwalkan oleh: Zharif Aziz");
    expect(groupText).not.toContain("Tuan Muda");

    const dmText = buildReminderDispatchText({
      ...baseRow,
      recipient: "6281385266775",
      origin_chat_type: "private",
      created_by_name: null,
    });
    expect(dmText).toContain("Halo Tuan Muda");
    expect(dmText).not.toContain("Dijadwalkan oleh:");

    expect(parseExplicitDurationMinutes("Schedule team sync tomorrow at 10am for 90 mins")).toBe(90);
  });
});
