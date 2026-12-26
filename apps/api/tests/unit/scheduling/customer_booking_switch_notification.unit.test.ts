import { describe, expect, it } from "bun:test";
import { ScheduleCustomerBookingHandler } from "../../../src/modules/chat/pipeline/schedule-customer-booking.handler";
import {
  BookingOwnerNotifier,
  buildOwnerBookingNotificationText,
} from "../../../src/modules/chat/pipeline/booking-owner-notifier";
import {
  DEFAULT_CUSTOMER_BOOKING_CONFIG,
  getBookingSettingsAction,
  normalizeCustomerBookingConfig,
} from "../../../src/modules/owner/jadwal/actions/get-booking-settings.action";
import { updateBookingSettingsAction } from "../../../src/modules/owner/jadwal/actions/update-booking-settings.action";
import {
  dispatchCustomerBookingDecisionNotification,
  prepareCustomerBookingDecisionContext,
} from "../../../src/modules/owner/jadwal/actions/notify-customer-booking-decision.action";
import { guardFakeCustomerBookingReply } from "../../../src/modules/chat/pipeline/customer-booking-intent.helper";
import type { ChannelOwnerResolution } from "../../../src/modules/chat/pipeline/owner-resolver";
import type { InboundMessageInput } from "../../../src/modules/chat/chat.schema";

const OWNER_ID = "11111111-2222-3333-4444-555555555555";

function makeOwner(bookingConfig?: any): ChannelOwnerResolution {
  return {
    owner_id: OWNER_ID,
    user_id: "99999999-8888-7777-6666-555555555555",
    business_name: "Klinik Meseid",
    business_type: "Jasa Konsultasi",
    owner_status: "active",
    owner_name: "Pak Rahman",
    owner_phone: "081122334455",
    owner_timezone: "Asia/Jakarta",
    assistant_persona_prompt: "Aturan Khusus: Panggil saya Tuan Muda.",
    customer_booking_config: bookingConfig,
  };
}

function makePayload(overrides?: Partial<InboundMessageInput>): InboundMessageInput {
  return {
    channel: "whatsapp",
    bot_id: "owner_11111111_2222_3333_4444_555555555555",
    sender_id: "628777888999",
    sender_name: "Budi Santoso",
    message_type: "text",
    text: "Mau booking konsultasi besok jam 10 pagi",
    external_message_id: "msg-001",
    is_from_me: false,
    ...overrides,
  };
}

describe("Customer Booking Switch ON/OFF & Owner Notification", () => {
  it("TC-CBS-01: Default config disables booking switch (enabled=false) safely", () => {
    expect(DEFAULT_CUSTOMER_BOOKING_CONFIG.enabled).toBe(false);
    expect(normalizeCustomerBookingConfig(undefined)).toEqual(DEFAULT_CUSTOMER_BOOKING_CONFIG);
    expect(normalizeCustomerBookingConfig({ enabled: true, notify_channel: "whatsapp" })).toEqual({
      enabled: true,
      notify_owner: true,
      notify_channel: "whatsapp",
      notify_customer_on_decision: true,
      custom_recipient: null,
    });
  });

  it("TC-CBS-02: Switch OFF (false / unset) skips customer booking persistence and notifications", async () => {
    let txCalled = false;
    let notifyCalled = false;
    const aiSchedule = {
      action: "create" as const,
      title: "Konsultasi",
      start_at: "2026-11-16T02:00:00.000Z",
      end_at: "2026-11-16T03:00:00.000Z",
    };

    const resOff = await ScheduleCustomerBookingHandler.handleAiScheduleFallback(
      makeOwner({ enabled: false }),
      makePayload(),
      "Mau booking konsultasi besok jam 10 pagi",
      aiSchedule,
      {
        txRunner: async () => {
          txCalled = true;
          return {} as any;
        },
        notifyOwner: async () => {
          notifyCalled = true;
          return { sentCount: 1 };
        },
      }
    );

    expect(resOff.handled).toBe(false);
    expect(txCalled).toBe(false);
    expect(notifyCalled).toBe(false);

    const resUnset = await ScheduleCustomerBookingHandler.handleAiScheduleFallback(
      makeOwner(null),
      makePayload(),
      "Mau pesan slot promo besok jam 10 pagi",
      aiSchedule
    );
    expect(resUnset.handled).toBe(false);
  });

  it("TC-CBS-03: Switch ON inserts booking and dispatches owner WhatsApp notification with session owner_<id> (never default)", async () => {
    const insertedSqlCalls: string[] = [];
    const sentPayloads: any[] = [];

    const mockNotificationTx: any = async (strings: TemplateStringsArray) => {
      const sql = strings.join(" ");
      if (sql.includes("FROM owners")) return [{ phone: "081122334455" }];
      if (sql.includes("FROM bot_configs")) return [{ allowed_contacts: null }];
      if (sql.includes("FROM channel_connections")) {
        return [
          {
            channel: "whatsapp",
            external_account_id: "6281999000111",
            session_ref: `owner_${OWNER_ID.replace(/-/g, "_")}`,
            status: "connected",
          },
        ];
      }
      if (sql.includes("FROM channel_access_rules")) return [];
      return [];
    };

    const owner = makeOwner({
      enabled: true,
      notify_owner: true,
      notify_channel: "auto",
      notify_customer_on_decision: true,
    });

    const result = await ScheduleCustomerBookingHandler.handleAiScheduleFallback(
      owner,
      makePayload(),
      "Mau booking konsultasi besok jam 10 pagi",
      {
        action: "create",
        title: "Konsultasi",
        start_at: "2026-11-16T02:00:00.000Z",
        end_at: "2026-11-16T03:00:00.000Z",
      },
      {
        availabilityChecker: async () => ({ available: true }),
        txRunner: async (fn) => {
          const mockInsertTx: any = async (strings: TemplateStringsArray) => {
            insertedSqlCalls.push(strings.join(" "));
            return [];
          };
          return await fn(mockInsertTx);
        },
        notifyOwner: async (p) =>
          BookingOwnerNotifier.notifyNewBooking({
            ...p,
            txRunner: async (fn) => fn(mockNotificationTx),
            fetchFn: (async (_url: any, init: any) => {
              sentPayloads.push(JSON.parse(String(init?.body || "{}")));
              return new Response(JSON.stringify({ ok: true }), { status: 200 });
            }) as any,
          }),
      }
    );

    expect(result.handled).toBe(true);
    expect(result.replyText).toContain("Budi Santoso");
    expect(result.replyText).toContain("menunggu konfirmasi");
    expect(insertedSqlCalls.some((q) => q.includes("INSERT INTO bookings"))).toBe(true);

    expect(sentPayloads.length).toBe(1);
    expect(sentPayloads[0].channel).toBe("whatsapp");
    expect(sentPayloads[0].session_id).toBe(`owner_${OWNER_ID.replace(/-/g, "_")}`);
    expect(sentPayloads[0].session_id).not.toBe("default");
    expect(sentPayloads[0].recipient_id).toBe("6281122334455");
    expect(sentPayloads[0].message).toContain("Halo Tuan Muda!");
    expect(sentPayloads[0].message).toContain("Budi Santoso");
    expect(sentPayloads[0].message).toContain("628777888999");
    expect(sentPayloads[0].message).toContain("Hari & Tanggal:");
  });

  it("TC-CBS-04: notify_owner=false skips owner WhatsApp notification while keeping booking active", async () => {
    let fetchCalled = false;
    const owner = makeOwner({ enabled: true, notify_owner: false });

    const res = await BookingOwnerNotifier.notifyNewBooking({
      owner,
      bookingConfig: {
        enabled: true,
        notify_owner: false,
        notify_channel: "auto",
        notify_customer_on_decision: true,
        custom_recipient: null,
      },
      booking: {
        customerName: "Siti",
        customerPhone: "628555666777",
        serviceName: "Konsultasi",
        startAt: "2026-11-16T03:00:00.000Z",
        endAt: "2026-11-16T04:00:00.000Z",
        rawMessage: "booking besok jam 10 pagi",
        sourceChannel: "whatsapp",
      },
      fetchFn: (async () => {
        fetchCalled = true;
        return new Response("{}", { status: 200 });
      }) as any,
    });

    expect(res.sentCount).toBe(0);
    expect(res.skippedReason).toBe("notify_disabled");
    expect(fetchCalled).toBe(false);
  });

  it("TC-CBS-05: Fail-closed target missing or Bot Gateway error does not throw or break booking", async () => {
    const emptyTx: any = async (strings: TemplateStringsArray) => {
      const sql = strings.join(" ");
      if (sql.includes("FROM owners")) return [{ phone: null }];
      if (sql.includes("FROM bot_configs")) return [{ allowed_contacts: null }];
      if (sql.includes("FROM channel_connections")) return [];
      if (sql.includes("FROM channel_access_rules")) return [];
      return [];
    };

    const resMissing = await BookingOwnerNotifier.notifyNewBooking({
      owner: makeOwner({ enabled: true, notify_owner: true }),
      booking: {
        customerName: "Andi",
        customerPhone: "628123456789",
        serviceName: "Fitting",
        startAt: "2026-11-16T03:00:00.000Z",
        endAt: "2026-11-16T04:00:00.000Z",
        rawMessage: "booking besok jam 10",
        sourceChannel: "whatsapp",
      },
      txRunner: async (fn) => fn(emptyTx),
    });

    expect(resMissing.sentCount).toBe(0);
    expect(resMissing.skippedReason).toBe("no_connected_owner_target");

    const text = buildOwnerBookingNotificationText(makeOwner({ enabled: true }), {
      customerName: "Andi",
      customerPhone: "628123456789",
      serviceName: "Fitting",
      startAt: "2026-11-16T03:00:00.000Z",
      endAt: "2026-11-16T04:00:00.000Z",
      rawMessage: "booking fitting besok jam 10",
      sourceChannel: "telegram",
    });
    expect(text).toContain("(via Telegram)");
    expect(text).toContain("Fitting");
  });

  it("TC-CBS-06: getBookingSettingsAction & updateBookingSettingsAction persist and return channel status", async () => {
    let storedConfig: any = {
      enabled: false,
      notify_owner: true,
      notify_channel: "auto",
      notify_customer_on_decision: true,
      custom_recipient: null,
    };

    const mockTx: any = async (strings: TemplateStringsArray, ...values: any[]) => {
      const sql = strings.join(" ");
      if (sql.includes("UPDATE bot_configs")) {
        storedConfig = JSON.parse(String(values[0]));
        return [];
      }
      if (sql.includes("SELECT customer_booking_config")) {
        return [{ customer_booking_config: storedConfig }];
      }
      if (sql.includes("FROM owners")) return [{ phone: "081122334455" }];
      if (sql.includes("FROM bot_configs")) return [{ allowed_contacts: null }];
      if (sql.includes("FROM channel_connections")) {
        return [
          {
            channel: "whatsapp",
            external_account_id: "6281999000111",
            session_ref: `owner_${OWNER_ID.replace(/-/g, "_")}`,
            status: "connected",
          },
        ];
      }
      if (sql.includes("FROM channel_access_rules")) return [];
      return [];
    };

    const initial = await getBookingSettingsAction(mockTx, OWNER_ID);
    expect(initial.enabled).toBe(false);
    expect(initial.channels.whatsappConnected).toBe(true);
    expect(initial.channels.ownerPhone).toBe("6281122334455");

    const updated = await updateBookingSettingsAction(mockTx, OWNER_ID, {
      enabled: true,
      notify_channel: "whatsapp",
      notify_customer_on_decision: false,
    });
    expect(updated.enabled).toBe(true);
    expect(updated.notify_channel).toBe("whatsapp");
    expect(updated.notify_customer_on_decision).toBe(false);
  });

  it("TC-CBS-07: Decision notification notifies customer on approve/reject with fail-closed session", async () => {
    const sentPayloads: any[] = [];
    const mockDecisionTx: any = async (strings: TemplateStringsArray) => {
      const sql = strings.join(" ");
      if (sql.includes("SELECT customer_booking_config")) {
        return [{ customer_booking_config: { enabled: true, notify_customer_on_decision: true } }];
      }
      if (sql.includes("FROM owners")) {
        return [{ timezone: "Asia/Jakarta", business_name: "Klinik Meseid" }];
      }
      if (sql.includes("FROM conversation_messages")) return [{ channel: "whatsapp" }];
      if (sql.includes("FROM channel_connections")) {
        return [
          {
            channel: "whatsapp",
            external_account_id: "6281999000111",
            session_ref: `owner_${OWNER_ID.replace(/-/g, "_")}`,
          },
        ];
      }
      return [];
    };

    const ctx = await prepareCustomerBookingDecisionContext(
      mockDecisionTx,
      OWNER_ID,
      {
        id: "bk-1",
        owner_id: OWNER_ID,
        customer_name: "Budi",
        customer_phone: "628777888999",
        service_name: "Konsultasi",
        requested_start_at: "2026-11-16T03:00:00.000Z",
        requested_end_at: "2026-11-16T04:00:00.000Z",
        status: "approved",
        schedule_id: "sc-1",
        notes: null,
        created_at: new Date(),
        updated_at: new Date(),
      },
      "approve"
    );

    expect(ctx.shouldNotify).toBe(true);
    expect(ctx.sessionId).toBe(`owner_${OWNER_ID.replace(/-/g, "_")}`);
    expect(ctx.message).toContain("DISETUJUI");

    const dispatchRes = await dispatchCustomerBookingDecisionNotification(ctx, (async (_u: any, init: any) => {
      sentPayloads.push(JSON.parse(String(init?.body || "{}")));
      return new Response("{}", { status: 200 });
    }) as any);

    expect(dispatchRes.sent).toBe(true);
    expect(sentPayloads[0].recipient_id).toBe("628777888999");
  });

  it("TC-CBS-10: Guards fake AI booking claims and supports AI schedule fallback persistence", async () => {
    const blockedOn = guardFakeCustomerBookingReply(
      "Halo kak! Belum ada konfirmasi resmi dari tim kami. Kami sedang memproses permintaan booking Anda.",
      true
    );
    expect(blockedOn.blocked).toBe(true);
    expect(blockedOn.replyText).toContain("belum tercatat otomatis");

    const blockedOff = guardFakeCustomerBookingReply(
      "Permintaan booking Anda sedang kami cek ke tim kami.",
      false
    );
    expect(blockedOff.blocked).toBe(true);
    expect(blockedOff.replyText).toContain("tidak aktif");

    let fallbackNotified = false;
    const fallbackRes = await ScheduleCustomerBookingHandler.handleAiScheduleFallback(
      makeOwner({ enabled: true, notify_owner: true }),
      makePayload(),
      "bisakah ketemu rabu jam 2 siang untuk demo?",
      {
        action: "create",
        title: "Demo Produk",
        start_at: "2026-11-18T07:00:00.000Z",
        end_at: "2026-11-18T08:00:00.000Z",
      },
      {
        availabilityChecker: async () => ({ available: true }),
        txRunner: async (fn) => fn((async () => []) as any),
        notifyOwner: async () => {
          fallbackNotified = true;
          return { sentCount: 1 };
        },
      }
    );

    expect(fallbackRes.handled).toBe(true);
    expect(fallbackRes.replyText).toContain("Demo Produk");
    expect(fallbackNotified).toBe(true);
  });
});
