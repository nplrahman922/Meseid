import { describe, expect, it } from "bun:test";
import { syncScheduleRemindersAction } from "../../../src/modules/owner/jadwal/actions/sync-schedule-reminders.action";
import { updateReminderSettingsAction } from "../../../src/modules/owner/jadwal/actions/update-reminder-settings.action";
import { deleteScheduleAction } from "../../../src/modules/owner/jadwal/actions/delete-schedule.action";
import { syncGoogleCalendarAction } from "../../../src/modules/owner/jadwal/actions/sync-google-calendar.action";
import { encryptBytes } from "../../../src/lib/crypto";

function createFakeReminderTx(seed: {
  schedules: Record<string, any>;
  config?: any;
  waConnected?: boolean;
  ownerPhone?: string;
  googleConn?: any;
  pendingReminders?: Array<{
    id: string;
    schedule_id: string;
    channel: string;
    recipient: string;
    lead_minutes: number;
    remind_at: string;
  }>;
}) {
  const queries: { sql: string; values: any[] }[] = [];
  const insertedReminders: any[] = [];
  const cancelledReminderIds: string[] = [];
  const cancelledReminderRowIds: string[] = [];

  const tx: any = async (strings: TemplateStringsArray, ...values: any[]) => {
    const sql = strings.join(" ? ").replace(/\s+/g, " ").trim();
    queries.push({ sql, values });

    if (sql.includes("FROM google_connections")) {
      return seed.googleConn ? [seed.googleConn] : [];
    }
    if (sql.includes("SELECT id, status, start_at, reminder_minutes_override")) {
      const id = String(values[0]);
      return seed.schedules[id] ? [seed.schedules[id]] : [];
    }
    if (sql.includes("SELECT id, channel, recipient, lead_minutes, remind_at FROM reminders")) {
      const scheduleId = String(values[0]);
      return (seed.pendingReminders || []).filter((r) => r.schedule_id === scheduleId);
    }
    if (sql.includes("UPDATE reminders SET status = 'cancelled'")) {
      const scheduleId = String(values[0]);
      if (sql.includes("id = ANY")) {
        const rawArray = String(values[2] || "").replace(/[{}]/g, "");
        const targetIds = rawArray ? rawArray.split(",") : [];
        cancelledReminderRowIds.push(...targetIds);
        return targetIds.map((id) => ({ id }));
      }
      if (sql.includes("remind_at >")) {
        const nowMs = new Date(String(values[2])).getTime();
        const graceMs = new Date(String(values[3])).getTime();
        const matched = (seed.pendingReminders || []).filter((r) => {
          if (r.schedule_id !== scheduleId) return false;
          const t = new Date(r.remind_at).getTime();
          return t > nowMs || t < graceMs;
        });
        cancelledReminderRowIds.push(...matched.map((r) => r.id));
        return matched.map((r) => ({ id: r.id }));
      }
      cancelledReminderIds.push(scheduleId);
      return [{ id: "rem-old-1" }];
    }
    if (sql.includes("SELECT schedule_reminder_config FROM bot_configs")) {
      return [{ schedule_reminder_config: seed.config ?? null }];
    }
    if (sql.includes("SELECT phone FROM owners")) {
      return [{ phone: seed.ownerPhone ?? "081234567890" }];
    }
    if (sql.includes("SELECT allowed_contacts FROM bot_configs")) {
      return [{ allowed_contacts: [] }];
    }
    if (sql.includes("FROM channel_connections")) {
      if (seed.waConnected === false) return [];
      return [
        {
          channel: "whatsapp",
          external_account_id: "6281234567890",
          session_ref: `owner_${String(values[0]).replace(/-/g, "_")}`,
          status: "connected",
        },
      ];
    }
    if (sql.includes("FROM channel_access_rules")) {
      return [];
    }
    if (sql.includes("INSERT INTO reminders")) {
      insertedReminders.push({
        ownerId: values[0],
        scheduleId: values[1],
        channel: values[2],
        recipient: values[3],
        leadMinutes: values[4],
        remindAt: values[5],
      });
      return [];
    }
    if (sql.includes("UPDATE bot_configs SET schedule_reminder_config")) {
      seed.config = JSON.parse(String(values[0]));
      return [];
    }
    if (sql.includes("FROM schedules WHERE owner_id =") && sql.includes("reminder_minutes_override IS NULL")) {
      return Object.values(seed.schedules)
        .filter((s) => s.status === "confirmed" && s.reminder_minutes_override === null)
        .map((s) => ({ id: s.id }));
    }
    if (sql.includes("SELECT id, google_event_id FROM schedules")) {
      const id = String(values[0]);
      return seed.schedules[id] ? [seed.schedules[id]] : [];
    }
    if (sql.includes("SELECT timezone FROM owners")) {
      return [{ timezone: "Asia/Makassar" }];
    }
    if (sql.includes("SELECT id, google_event_id, status") && sql.includes("FROM schedules")) {
      return Object.values(seed.schedules).filter((s) => s.google_event_id);
    }
    if (sql.includes("INSERT INTO schedules")) {
      const googleEventId = String(values[1]);
      const existing = Object.values(seed.schedules).find((s) => s.google_event_id === googleEventId);
      if (existing) {
        existing.title = values[2];
        existing.start_at = values[3];
        existing.end_at = values[4];
        existing.status = "confirmed";
        return [{ id: existing.id }];
      }
      const newId = `sched-${googleEventId}`;
      seed.schedules[newId] = {
        id: newId,
        google_event_id: googleEventId,
        title: values[2],
        start_at: values[3],
        end_at: values[4],
        status: "confirmed",
        reminder_minutes_override: null,
        notify_on_start_override: null,
      };
      return [{ id: newId }];
    }
    if (sql.includes("UPDATE schedules SET status = 'cancelled'")) {
      for (const s of Object.values(seed.schedules)) {
        if (s.id === values[0] || s.google_event_id === values[1]) {
          s.status = "cancelled";
          return [{ id: s.id }];
        }
      }
      return [];
    }
    return [];
  };

  return { tx, queries, insertedReminders, cancelledReminderIds, cancelledReminderRowIds, schedules: seed.schedules };
}

describe("Schedule Reminders — Hybrid Sync, Tight Rule & Google Sync Protection", () => {
  const ownerId = "11111111-1111-1111-1111-111111111111";

  it("TC-HYB-01 & TC-HYB-02: Default global (10m) vs custom per-meet overrides (20m, 10m, 5m) + mandatory start (0m)", async () => {
    const now = new Date("2026-11-14T15:00:00+08:00");
    const mock = createFakeReminderTx({
      config: { enabled: true, lead_minutes: [10], notify_on_start: true, preferred_channel: "auto" },
      schedules: {
        "meet-a": { id: "meet-a", status: "confirmed", start_at: "2026-11-14T16:00:00+08:00", reminder_minutes_override: [20], notify_on_start_override: null },
        "meet-b": { id: "meet-b", status: "confirmed", start_at: "2026-11-14T17:00:00+08:00", reminder_minutes_override: null, notify_on_start_override: null },
        "meet-c": { id: "meet-c", status: "confirmed", start_at: "2026-11-14T18:00:00+08:00", reminder_minutes_override: [5], notify_on_start_override: null },
      },
    });

    await syncScheduleRemindersAction(mock.tx, ownerId, "meet-a", { now });
    await syncScheduleRemindersAction(mock.tx, ownerId, "meet-b", { now });
    await syncScheduleRemindersAction(mock.tx, ownerId, "meet-c", { now });

    const leadsA = mock.insertedReminders.filter((r) => r.scheduleId === "meet-a").map((r) => r.leadMinutes);
    const leadsB = mock.insertedReminders.filter((r) => r.scheduleId === "meet-b").map((r) => r.leadMinutes);
    const leadsC = mock.insertedReminders.filter((r) => r.scheduleId === "meet-c").map((r) => r.leadMinutes);

    expect(leadsA).toEqual([20, 0]);
    expect(leadsB).toEqual([10, 0]);
    expect(leadsC).toEqual([5, 0]);
  });

  it("TC-HYB-03: Changing global default only rebuilds schedules with override IS NULL", async () => {
    const now = new Date("2026-11-14T15:00:00+08:00");
    const mock = createFakeReminderTx({
      config: { enabled: true, lead_minutes: [10], notify_on_start: true, preferred_channel: "auto" },
      schedules: {
        "meet-custom": { id: "meet-custom", status: "confirmed", start_at: "2026-11-14T17:00:00+08:00", reminder_minutes_override: [20], notify_on_start_override: null },
        "meet-global": { id: "meet-global", status: "confirmed", start_at: "2026-11-14T18:00:00+08:00", reminder_minutes_override: null, notify_on_start_override: null },
      },
    });

    const res = await updateReminderSettingsAction(mock.tx, ownerId, { lead_minutes: [30] }, { now });
    expect(res.rebuiltSchedules).toBe(1);
    expect(mock.insertedReminders.every((r) => r.scheduleId === "meet-global")).toBe(true);
    expect(mock.insertedReminders.map((r) => r.leadMinutes)).toEqual([30, 0]);
  });

  it("TC-HYB-04 & TC-HYB-05: Skips tight pre-reminders (remind_at <= now) while keeping start-time notification (0m) & non-tight offsets", async () => {
    const nowTight15 = new Date("2026-11-14T14:15:00+08:00");
    const mock1 = createFakeReminderTx({
      config: { enabled: true, lead_minutes: [15], notify_on_start: true, preferred_channel: "auto" },
      schedules: {
        "meet-tight": { id: "meet-tight", status: "confirmed", start_at: "2026-11-14T14:30:00+08:00", reminder_minutes_override: null, notify_on_start_override: null },
      },
    });

    const res1 = await syncScheduleRemindersAction(mock1.tx, ownerId, "meet-tight", { now: nowTight15 });
    expect(res1.skippedTightMinutes).toEqual([15]);
    expect(mock1.insertedReminders.map((r) => r.leadMinutes)).toEqual([0]);

    const nowMulti = new Date("2026-11-14T14:20:00+08:00");
    const mock2 = createFakeReminderTx({
      config: { enabled: true, lead_minutes: [30, 5], notify_on_start: true, preferred_channel: "auto" },
      schedules: {
        "meet-multi": { id: "meet-multi", status: "confirmed", start_at: "2026-11-14T14:30:00+08:00", reminder_minutes_override: null, notify_on_start_override: null },
      },
    });

    const res2 = await syncScheduleRemindersAction(mock2.tx, ownerId, "meet-multi", { now: nowMulti });
    expect(res2.skippedTightMinutes).toEqual([30]);
    expect(mock2.insertedReminders.map((r) => r.leadMinutes)).toEqual([5, 0]);
  });

  it("TC-HYB-06: Past start_at produces 0 reminders, and deleteScheduleAction cancels pending reminders", async () => {
    const now = new Date("2026-11-14T16:00:00+08:00");
    const mock = createFakeReminderTx({
      schedules: {
        "meet-past": { id: "meet-past", status: "confirmed", start_at: "2026-11-14T15:30:00+08:00", google_event_id: null, reminder_minutes_override: null },
        "meet-del": { id: "meet-del", status: "confirmed", start_at: "2026-11-14T18:00:00+08:00", google_event_id: null, reminder_minutes_override: null },
      },
    });

    const pastRes = await syncScheduleRemindersAction(mock.tx, ownerId, "meet-past", { now });
    expect(pastRes.skippedPastStart).toBe(true);
    expect(mock.insertedReminders).toHaveLength(0);

    await deleteScheduleAction(mock.tx, ownerId, "meet-del");
    expect(mock.cancelledReminderIds).toContain("meet-del");
  });

  it("TC-GCAL-01 & TC-GCAL-02 & TC-GCAL-03: Google Calendar sync preserves local per-meet override, creates global reminders for new events, and cancels cancelled events", async () => {
    const origFetch = globalThis.fetch;
    const futureStart = new Date(Date.now() + 3 * 3600_000).toISOString();
    const futureEnd = new Date(Date.now() + 4 * 3600_000).toISOString();
    const future2Start = new Date(Date.now() + 5 * 3600_000).toISOString();
    const future2End = new Date(Date.now() + 6 * 3600_000).toISOString();

    const mock = createFakeReminderTx({
      config: { enabled: true, lead_minutes: [10], notify_on_start: true, preferred_channel: "auto" },
      googleConn: {
        access_token_enc: encryptBytes("token"),
        refresh_token_enc: encryptBytes("refresh"),
        token_expires_at: new Date(Date.now() + 3600_000),
        scopes: ["https://www.googleapis.com/auth/calendar.events"],
        calendar_id: "primary",
        status: "connected",
      },
      schedules: {
        "sched-evt-1": {
          id: "sched-evt-1",
          google_event_id: "evt-1",
          title: "Meet Lama",
          status: "confirmed",
          start_at: futureStart,
          end_at: futureEnd,
          reminder_minutes_override: [20],
          notify_on_start_override: null,
        },
        "sched-evt-gone": {
          id: "sched-evt-gone",
          google_event_id: "evt-gone",
          title: "Meet Dibatalkan",
          status: "confirmed",
          start_at: future2Start,
          end_at: future2End,
          reminder_minutes_override: null,
          notify_on_start_override: null,
        },
      },
    });

    (globalThis as any).fetch = async () =>
      new Response(
        JSON.stringify({
          items: [
            { id: "evt-1", summary: "Meet Diupdate", status: "confirmed", start: { dateTime: futureStart }, end: { dateTime: futureEnd } },
            { id: "evt-2", summary: "Meet Baru GCal", status: "confirmed", start: { dateTime: future2Start }, end: { dateTime: future2End } },
            { id: "evt-gone", status: "cancelled" },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );

    try {
      const syncRes = await syncGoogleCalendarAction(mock.tx, ownerId);
      expect(syncRes.updatedCount).toBe(1);
      expect(syncRes.createdCount).toBe(1);
      expect(syncRes.cancelledCount).toBe(1);
      expect(mock.schedules["sched-evt-1"].reminder_minutes_override).toEqual([20]);
      expect(mock.insertedReminders.filter((r) => r.scheduleId === "sched-evt-1").map((r) => r.leadMinutes)).toEqual([20, 0]);
      expect(mock.insertedReminders.filter((r) => r.scheduleId === "sched-evt-2").map((r) => r.leadMinutes)).toEqual([10, 0]);
      expect(mock.cancelledReminderIds).toContain("sched-evt-gone");
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});
