import { afterEach, describe, expect, it, mock } from "bun:test";
import { ScheduleTimeParser } from "../../../src/modules/chat/pipeline/schedule-time.parser";
import { formatIndoDateRange } from "../../../src/modules/chat/pipeline/schedule-format.util";
import {
  syncGoogleCalendarAction,
  GoogleSyncError,
} from "../../../src/modules/owner/jadwal/actions/sync-google-calendar.action";
import { getGoogleStatusAction } from "../../../src/modules/owner/jadwal/actions/get-google-status.action";
import { checkScheduleAvailabilityAction } from "../../../src/modules/owner/jadwal/actions/check-schedule-availability.action";
import { findAvailableSlotsAction } from "../../../src/modules/owner/jadwal/actions/find-available-slots.action";
import { proposeBookingTimeAction } from "../../../src/modules/owner/jadwal/actions/propose-booking-time.action";
import { encryptBytes } from "../../../src/lib/crypto";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

function makeConnRow(overrides: Record<string, any> = {}) {
  return {
    access_token_enc: encryptBytes("test-access-token"),
    refresh_token_enc: encryptBytes("test-refresh-token"),
    token_expires_at: new Date(Date.now() + 3600_000),
    scopes: ["https://www.googleapis.com/auth/calendar.events"],
    calendar_id: "cal-usaha-1",
    status: "connected",
    ...overrides,
  };
}

describe("Google Calendar & Scheduling Audit Fixes", () => {
  it("1. Parses 12h English times like '3 pm' without NaN minute and formats per owner timezone", () => {
    const t3pm = ScheduleTimeParser.extractHourMinute("ketemuan jam 3 pm dong");
    expect(t3pm).toMatchObject({ hour: 15, minute: 0 });

    const t12am = ScheduleTimeParser.extractHourMinute("12 am");
    expect(t12am).toMatchObject({ hour: 0, minute: 0 });

    const ref = new Date("2026-11-10T02:00:00Z"); // 10:00 WITA
    const parsedWita = ScheduleTimeParser.parseDateTimeRange("Besok jam 3 pm tujuannya meeting", ref, "Asia/Makassar");
    expect(parsedWita).not.toBeNull();
    const startUtcHour = new Date(parsedWita!.startAt).getUTCHours();
    // 15:00 WITA (UTC+8) = 07:00 UTC
    expect(startUtcHour).toBe(7);

    const formatted = formatIndoDateRange(parsedWita!.startAt, parsedWita!.endAt, "Asia/Makassar");
    expect(formatted).toContain("WITA");
    expect(formatted).toContain("15.00");
  });

  it("3. getGoogleStatusAction verifies token presence and includes accountEmail & timezone", async () => {
    const fakeTx: any = async () => [
      {
        scopes: ["https://www.googleapis.com/auth/calendar.events"],
        calendar_id: "biz-cal",
        status: "connected",
        has_token: false,
        updated_at: new Date(),
        account_email: "owner@toko.id",
        timezone: "Asia/Makassar",
      },
    ];

    const st = await getGoogleStatusAction(fakeTx, "owner-1");
    expect(st.connected).toBe(false);
    expect(st.accountEmail).toBe("owner@toko.id");
    expect(st.timezone).toBe("Asia/Makassar");
  });

  it("4. syncGoogleCalendarAction throws GoogleSyncError when unconfigured instead of faking syncedCount=0", async () => {
    const fakeTx: any = async () => [];
    await expect(syncGoogleCalendarAction(fakeTx, "owner-1")).rejects.toBeInstanceOf(GoogleSyncError);
  });

  it("5. syncGoogleCalendarAction imports All-Day events and reconciles deleted Google events", async () => {
    const updates: string[] = [];
    const upserts: string[] = [];

    const fakeTx: any = async (strings: TemplateStringsArray, ...values: any[]) => {
      const q = strings.join("?");
      if (q.includes("SELECT timezone FROM owners")) {
        return [{ timezone: "Asia/Jakarta" }];
      }
      if (q.includes("FROM google_connections")) {
        return [makeConnRow()];
      }
      if (q.includes("FROM schedules")) {
        return [
          { id: "loc-1", google_event_id: "ev-kept", status: "confirmed" },
          { id: "loc-2", google_event_id: "ev-deleted-on-google", status: "confirmed" },
        ];
      }
      if (q.includes("INSERT INTO schedules")) {
        upserts.push(String(values[1]));
        return [];
      }
      if (q.includes("UPDATE schedules SET status = 'cancelled'")) {
        updates.push(String(values[0]));
        return [];
      }
      return [];
    };

    globalThis.fetch = mock(async () =>
      new Response(
        JSON.stringify({
          items: [
            {
              id: "ev-allday",
              summary: "Cuti Bersama",
              status: "confirmed",
              start: { date: "2026-11-20" },
              end: { date: "2026-11-21" },
            },
            {
              id: "ev-kept",
              summary: "Meeting Vendor",
              status: "confirmed",
              start: { dateTime: "2026-11-15T10:00:00+07:00" },
              end: { dateTime: "2026-11-15T11:00:00+07:00" },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    ) as any;

    const result = await syncGoogleCalendarAction(fakeTx, "owner-1");
    expect(result.syncedCount).toBe(2);
    expect(result.createdCount).toBe(1);
    expect(result.updatedCount).toBe(1);
    expect(result.cancelledCount).toBe(1);
    expect(upserts).toContain("ev-allday");
    expect(updates).toContain("loc-2");
  });

  it("6. checkScheduleAvailabilityAction flags Google FreeBusy conflict", async () => {
    const fakeTx: any = async (strings: TemplateStringsArray) => {
      const q = strings.join("?");
      if (q.includes("FROM schedules")) return [];
      if (q.includes("FROM google_connections")) return [makeConnRow()];
      return [];
    };

    globalThis.fetch = mock(async () =>
      new Response(
        JSON.stringify({
          calendars: {
            "cal-usaha-1": {
              busy: [{ start: "2026-11-15T03:00:00Z", end: "2026-11-15T04:00:00Z" }],
            },
          },
        }),
        { status: 200 }
      )
    ) as any;

    const avail = await checkScheduleAvailabilityAction(
      fakeTx,
      "owner-1",
      "2026-11-15T03:00:00Z",
      "2026-11-15T04:00:00Z"
    );
    expect(avail.available).toBe(false);
    expect(avail.source).toBe("google");
  });

  it("7. findAvailableSlotsAction returns dynamic slots honoring business_hours", async () => {
    const fakeTx: any = async (strings: TemplateStringsArray) => {
      const q = strings.join("?");
      if (q.includes("FROM owners o")) {
        return [
          {
            timezone: "Asia/Jakarta",
            business_hours: { is24Hours: true, weekly: [], exceptions: [] },
          },
        ];
      }
      return [];
    };

    const future = new Date(Date.now() + 2 * 24 * 3600_000);
    const slots = await findAvailableSlotsAction(fakeTx, "owner-1", future, 60, 2, "Asia/Jakarta");
    expect(slots.length).toBe(2);
    expect(slots[0]!.label).toContain("WIB");
  });

  it("8. proposeBookingTimeAction sends WhatsApp via owner_<id> session (fail-closed if no channel)", async () => {
    let sentPayload: any = null;
    const baseTx = (hasChannel: boolean): any => async (strings: TemplateStringsArray) => {
      const q = strings.join("?");
      if (q.includes("FROM bookings")) {
        return [
          {
            id: "bk-1",
            owner_id: "own-1",
            customer_name: "Andi",
            customer_phone: "6281234567890",
            service_name: "Konsultasi",
            requested_start_at: new Date("2026-11-15T03:00:00Z"),
            requested_end_at: new Date("2026-11-15T04:00:00Z"),
            status: "pending",
            notes: null,
          },
        ];
      }
      if (q.includes("FROM schedules") || q.includes("FROM google_connections")) return [];
      if (q.includes("FROM owners")) return [{ timezone: "Asia/Jakarta", business_name: "Klinik Maju" }];
      if (q.includes("FROM conversation_messages")) return [{ channel: "whatsapp" }];
      if (q.includes("FROM channel_connections")) {
        return hasChannel
          ? [{ channel: "whatsapp", external_account_id: "628999", session_ref: "owner_own-1" }]
          : [];
      }
      if (q.includes("UPDATE bookings")) {
        return [{ id: "bk-1", status: "negotiating" }];
      }
      return [];
    };

    await expect(
      proposeBookingTimeAction(baseTx(false), "own-1", "bk-1", {
        proposedStartAt: "2026-11-16T03:00:00Z",
        proposedEndAt: "2026-11-16T04:00:00Z",
      })
    ).rejects.toThrow(/Tidak ada kanal/);

    globalThis.fetch = mock(async (_url, init: any) => {
      sentPayload = JSON.parse(init.body);
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as any;

    const updated = await proposeBookingTimeAction(baseTx(true), "own-1", "bk-1", {
      proposedStartAt: "2026-11-16T03:00:00Z",
      proposedEndAt: "2026-11-16T04:00:00Z",
      note: "Slot kemarin penuh",
    });

    expect(updated.status).toBe("negotiating");
    expect(sentPayload.session_id).toBe("owner_own-1");
    expect(sentPayload.session_id).not.toBe("default");
    expect(sentPayload.recipient_id).toBe("6281234567890");
  });
});
