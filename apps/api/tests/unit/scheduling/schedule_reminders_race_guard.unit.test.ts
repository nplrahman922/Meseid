import { describe, expect, it } from "bun:test";
import { syncScheduleRemindersAction } from "../../../src/modules/owner/jadwal/actions/sync-schedule-reminders.action";
import { syncGoogleCalendarAction } from "../../../src/modules/owner/jadwal/actions/sync-google-calendar.action";
import { encryptBytes } from "../../../src/lib/crypto";

function createRaceMockTx(seed: {
  schedules: Record<string, any>;
  pendingReminders?: Array<{
    id: string;
    schedule_id: string;
    channel: string;
    recipient: string;
    lead_minutes: number;
    remind_at: string;
  }>;
  googleConn?: any;
}) {
  const cancelledRowIds: string[] = [];
  const scheduleWrites: string[] = [];
  const insertedReminders: any[] = [];

  const tx: any = async (strings: TemplateStringsArray, ...values: any[]) => {
    const sql = strings.join(" ? ").replace(/\s+/g, " ").trim();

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
        cancelledRowIds.push(...targetIds);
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
        cancelledRowIds.push(...matched.map((r) => r.id));
        return matched.map((r) => ({ id: r.id }));
      }
      cancelledRowIds.push(scheduleId);
      return [{ id: "all-pending" }];
    }
    if (sql.includes("SELECT schedule_reminder_config FROM bot_configs")) {
      return [{ schedule_reminder_config: { enabled: true, lead_minutes: [10], notify_on_start: true, preferred_channel: "auto" } }];
    }
    if (sql.includes("SELECT phone FROM owners")) return [{ phone: "081234567890" }];
    if (sql.includes("SELECT allowed_contacts FROM bot_configs")) return [{ allowed_contacts: [] }];
    if (sql.includes("FROM channel_connections")) {
      return [{ channel: "whatsapp", external_account_id: "6281234567890", session_ref: "owner_test", status: "connected" }];
    }
    if (sql.includes("FROM channel_access_rules")) return [];
    if (sql.includes("INSERT INTO reminders")) {
      insertedReminders.push({ scheduleId: values[1], leadMinutes: values[4] });
      return [];
    }
    if (sql.includes("SELECT timezone FROM owners")) return [{ timezone: "Asia/Singapore" }];
    if (sql.includes("SELECT id, google_event_id, status") && sql.includes("FROM schedules")) {
      return Object.values(seed.schedules).filter((s) => s.google_event_id);
    }
    if (sql.includes("INSERT INTO schedules")) {
      scheduleWrites.push(String(values[1]));
      return [{ id: String(values[1]) }];
    }
    return [];
  };

  return { tx, cancelledRowIds, scheduleWrites, insertedReminders };
}

describe("Schedule Reminders — Anti-Race Guard & Unchanged GCal Event Skip", () => {
  const ownerId = "11111111-1111-1111-1111-111111111111";

  it("TC-RACE-01 & TC-RACE-02: Protects just-due pending reminders (2s past H-10 or H-0) from premature cancellation", async () => {
    const startIso = "2026-11-16T05:00:00.000Z";
    const h10Iso = "2026-11-16T04:50:00.000Z";

    const mockPre = createRaceMockTx({
      schedules: {
        "sched-1300": { id: "sched-1300", status: "confirmed", start_at: startIso, reminder_minutes_override: null, notify_on_start_override: null },
      },
      pendingReminders: [
        { id: "rem-h10", schedule_id: "sched-1300", channel: "whatsapp", recipient: "6281234567890", lead_minutes: 10, remind_at: h10Iso },
        { id: "rem-h0", schedule_id: "sched-1300", channel: "whatsapp", recipient: "6281234567890", lead_minutes: 0, remind_at: startIso },
      ],
    });

    const preRes = await syncScheduleRemindersAction(mockPre.tx, ownerId, "sched-1300", {
      now: new Date("2026-11-16T04:50:02.762Z"),
    });
    expect(preRes.cancelledCount).toBe(0);
    expect(mockPre.cancelledRowIds).toHaveLength(0);

    const mockStart = createRaceMockTx({
      schedules: {
        "sched-1300": { id: "sched-1300", status: "confirmed", start_at: startIso, reminder_minutes_override: null, notify_on_start_override: null },
      },
      pendingReminders: [
        { id: "rem-h0", schedule_id: "sched-1300", channel: "whatsapp", recipient: "6281234567890", lead_minutes: 0, remind_at: startIso },
      ],
    });

    const startRes = await syncScheduleRemindersAction(mockStart.tx, ownerId, "sched-1300", {
      now: new Date("2026-11-16T05:00:02.782Z"),
    });
    expect(startRes.cancelledCount).toBe(0);
    expect(mockStart.cancelledRowIds).toHaveLength(0);
  });

  it("TC-RACE-03: Google Calendar background sync skips unchanged confirmed events without rewriting schedules or reminders", async () => {
    const origFetch = globalThis.fetch;
    const futureStart = new Date(Date.now() + 3 * 3600_000).toISOString();
    const futureEnd = new Date(Date.now() + 4 * 3600_000).toISOString();

    const mock = createRaceMockTx({
      googleConn: {
        access_token_enc: encryptBytes("token"),
        refresh_token_enc: encryptBytes("refresh"),
        token_expires_at: new Date(Date.now() + 3600_000),
        scopes: ["https://www.googleapis.com/auth/calendar.events"],
        calendar_id: "primary",
        status: "connected",
      },
      schedules: {
        "sched-unchanged": {
          id: "sched-unchanged",
          google_event_id: "evt-same",
          title: "Bertemu Pak Fajri",
          status: "confirmed",
          start_at: futureStart,
          end_at: futureEnd,
          reminder_minutes_override: null,
          notify_on_start_override: null,
        },
      },
    });

    (globalThis as any).fetch = async () =>
      new Response(
        JSON.stringify({
          items: [
            { id: "evt-same", summary: "Bertemu Pak Fajri", status: "confirmed", start: { dateTime: futureStart }, end: { dateTime: futureEnd } },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );

    try {
      const syncRes = await syncGoogleCalendarAction(mock.tx, ownerId);
      expect(syncRes.updatedCount).toBe(0);
      expect(syncRes.createdCount).toBe(0);
      expect(mock.scheduleWrites).toHaveLength(0);
      expect(mock.insertedReminders).toHaveLength(0);
      expect(mock.cancelledRowIds).toHaveLength(0);
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});
