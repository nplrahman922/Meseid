import { describe, expect, it } from "bun:test";
import { withOwnerContext, withSystemContext } from "../../../src/db/client";
import { sanitizeBookingServiceName } from "../../../src/modules/chat/pipeline/booking-executor-helpers.util";
import { ScheduleCustomerBookingExecutor } from "../../../src/modules/chat/pipeline/schedule-customer-booking.executor";
import { ScheduleHallucinationInterceptor } from "../../../src/modules/chat/pipeline/schedule-hallucination.interceptor";
import { inspectRecurringOrLongRangeSchedule } from "../../../src/modules/chat/pipeline/schedule-recurrence-guard.helper";
import type { ChannelOwnerResolution } from "../../../src/modules/chat/pipeline/owner-resolver";
import type { InboundMessageInput } from "../../../src/modules/chat/chat.schema";

const OWNER_ID = "11111111-2222-3333-4444-555555555555";

function makeOwner(bookingConfig: any): ChannelOwnerResolution {
  return {
    owner_id: OWNER_ID,
    user_id: "99999999-8888-7777-6666-555555555555",
    business_name: "Meseid ID",
    business_type: "SaaS Service",
    owner_status: "active",
    owner_name: "EnBee",
    owner_phone: "081385266775",
    owner_timezone: "Asia/Singapore",
    assistant_persona_prompt: "Aturan Khusus: Panggil saya Tuan Muda.",
    customer_booking_config: bookingConfig,
  };
}

function makeCustomerPayload(text: string): InboundMessageInput {
  return {
    channel: "whatsapp",
    bot_id: "6281522849183",
    sender_id: "62895384896995",
    sender_name: "Rizal",
    chat_id: "182824057491476@lid",
    chat_type: "private",
    message_type: "text",
    text,
    external_message_id: `msg-${Date.now()}`,
    is_from_me: false,
  };
}

describe("Customer Booking 2-Langkah (Admin), Saklar ON/OFF UI & Recurrence Guard", () => {
  it("1. Saklar booking OFF tidak mengganggu obrolan biasa ('ya'/'batal') & menahan pembuatan draft", async () => {
    let txCalled = false;
    const ownerOff = makeOwner({ enabled: false });

    const casualYa = await ScheduleCustomerBookingExecutor.execute({
      owner: ownerOff,
      payload: makeCustomerPayload("ya"),
      userMessage: "ya",
      aiReply: "Baik kak, silakan.",
      aiSchedule: null,
      deps: {
        txRunner: async () => {
          txCalled = true;
          return null as any;
        },
      },
    });
    expect(casualYa.handled).toBe(false);
    expect(txCalled).toBe(false);

    const blockedWhenOff = await ScheduleCustomerBookingExecutor.execute({
      owner: ownerOff,
      payload: makeCustomerPayload("Mau booking konsultasi besok jam 10 pagi"),
      userMessage: "Mau booking konsultasi besok jam 10 pagi",
      aiReply: "",
      aiSchedule: {
        action: "create",
        title: "Konsultasi",
        start_at: "2026-11-23T02:00:00.000Z",
        end_at: "2026-11-23T03:00:00.000Z",
      },
    });
    expect(blockedWhenOff.handled).toBe(true);
    expect(blockedWhenOff.replyText).toContain("tidak aktif");
  });

  it("2. Alur booking mode admin 2-langkah: Hybrid fallback -> Template Konfirmasi -> 'Ya' masuk DB bookings & notif owner", async () => {
    const store: any[] = [];
    const insertedBookings: any[] = [];
    const ownerNotifs: any[] = [];
    const ownerOn = makeOwner({ enabled: true, notify_owner: true, notify_channel: "auto" });

    const mockTxRunner: any = async (fn: any) => {
      const tx: any = async (strings: TemplateStringsArray, ...vals: any[]) => {
        const sql = strings.join(" ? ").replace(/\s+/g, " ");
        if (sql.includes("FROM pending_actions")) {
          return store.filter((r) => r.status === "pending").slice(-1);
        }
        if (sql.includes("UPDATE pending_actions") && sql.includes("expired")) {
          for (const r of store) {
            if (r.status === "pending") r.status = "expired";
          }
          return [];
        }
        if (sql.includes("INSERT INTO pending_actions")) {
          const rawVal = vals[2];
          const normalizedPayload =
            rawVal && typeof rawVal === "object" && "value" in rawVal
              ? rawVal.value
              : typeof rawVal === "string"
                ? JSON.parse(rawVal)
                : rawVal;
          store.push({
            id: `pa-cust-${store.length + 1}`,
            type: vals[1],
            payload: normalizedPayload,
            status: "pending",
            expires_at: new Date(Date.now() + 900_000),
          });
          return [];
        }
        if (sql.includes("UPDATE pending_actions") && sql.includes("SET status =")) {
          const found = store.find((r) => r.id === vals[1]);
          if (found) found.status = vals[0];
          return [];
        }
        if (sql.includes("INSERT INTO bookings")) {
          insertedBookings.push({
            owner_id: vals[0],
            customer_name: vals[1],
            service_name: vals[3],
            start_at: vals[4],
          });
          return [];
        }
        return [];
      };
      return await fn(tx);
    };

    const step1 = await ScheduleCustomerBookingExecutor.execute({
      owner: ownerOn,
      payload: makeCustomerPayload("Mau booking konsultasi Meseid besok jam 10 pagi"),
      userMessage: "Mau booking konsultasi Meseid besok jam 10 pagi",
      aiReply: "Baik kak, kami siapkan rinciannya ya.",
      aiSchedule: null,
      deps: {
        txRunner: mockTxRunner,
        availabilityChecker: async () => ({ available: true }),
      },
    });
    expect(step1.handled).toBe(true);
    expect(step1.replyText).toContain("Konfirmasi Permintaan Booking");
    expect(step1.replyText).toContain("Ketik *Ya*");
    expect(insertedBookings.length).toBe(0);
    expect(store.length).toBe(1);

    const step2 = await ScheduleCustomerBookingExecutor.execute({
      owner: ownerOn,
      payload: makeCustomerPayload("Ya"),
      userMessage: "Ya",
      aiReply: "Baik.",
      aiSchedule: null,
      deps: {
        txRunner: mockTxRunner,
        availabilityChecker: async () => ({ available: true }),
        notifyOwner: async (p) => {
          ownerNotifs.push(p);
          return { sentCount: 1 };
        },
      },
    });
    expect(step2.handled).toBe(true);
    expect(step2.replyText).toContain("menunggu konfirmasi");
    expect(insertedBookings.length).toBe(1);
    expect(ownerNotifs.length).toBe(1);
    expect(store[0].status).toBe("confirmed");
  });

  it("3. Pembatalan draf booking ('Batal') menolak simpan booking & menyetel status cancelled", async () => {
    const store: any[] = [
      {
        id: "pa-cust-cancel",
        type: "create_customer_booking",
        payload: {
          service_name: "Konsultasi",
          start_at: "2026-11-23T02:00:00.000Z",
          end_at: "2026-11-23T03:00:00.000Z",
          raw_message: "booking besok jam 10",
          origin_channel: "whatsapp",
          origin_chat_type: "private",
          origin_sender_id: "62895384896995",
        },
        status: "pending",
      },
    ];
    let bookingInserted = false;
    const mockTxRunner: any = async (fn: any) => {
      const tx: any = async (strings: TemplateStringsArray, ...vals: any[]) => {
        const sql = strings.join(" ? ");
        if (sql.includes("FROM pending_actions")) return store;
        if (sql.includes("UPDATE pending_actions")) {
          store[0].status = vals[0];
          return [];
        }
        if (sql.includes("INSERT INTO bookings")) {
          bookingInserted = true;
          return [];
        }
        return [];
      };
      return await fn(tx);
    };

    const res = await ScheduleCustomerBookingExecutor.execute({
      owner: makeOwner({ enabled: true }),
      payload: makeCustomerPayload("Batal"),
      userMessage: "Batal",
      aiReply: "",
      deps: { txRunner: mockTxRunner },
    });
    expect(res.handled).toBe(true);
    expect(res.replyText).toContain("Dibatalkan");
    expect(store[0].status).toBe("cancelled");
    expect(bookingInserted).toBe(false);
  });

  it("4. Guard Jadwal Berulang / Rentang 100 Tahun (s/d 2126) menolak eksplisit tanpa diam-diam membuat 1 jadwal", async () => {
    const ownerGuard = inspectRecurringOrLongRangeSchedule({
      userMessage: "jadwalkan pertemuan topik: rapat rentang dari besok sampain 22 november 2126",
      salutation: "Tuan Muda",
      isCustomerMode: false,
    });
    expect(ownerGuard.blocked).toBe(true);
    expect(ownerGuard.replyText).toContain("2126");

    const confirmGuard = inspectRecurringOrLongRangeSchedule({
      userMessage: "ya pastikan ada jadwal setiap hari sampai rentang waktu itu",
      salutation: "Tuan Muda",
      isCustomerMode: false,
    });
    expect(confirmGuard.blocked).toBe(true);

    const intercepted = await ScheduleHallucinationInterceptor.handle(
      makeOwner({ enabled: true }),
      "Draf agenda: Rapat besok jam 10.00",
      "jadwalkan rapat setiap hari dari besok sampai 22 november 2126",
      {
        action: "create",
        title: "Rapat",
        start_at: "2026-11-23T02:00:00.000Z",
        end_at: "2026-11-23T03:00:00.000Z",
      }
    );
    expect(intercepted.intercepted).toBe(true);
    expect(intercepted.replyText).toContain("2126");
  });

  it("5. Integrasi PostgreSQL riil (meseid_test): draf JSONB object + Fast-Path 'Ya' masuk tabel bookings & bersihkan typo", async () => {
    expect(sanitizeBookingServiceName("Janemu temu - Besok jam 13.00 WIB")).toBe("Janji Temu");

    const ownerRow = await withSystemContext(async (tx) => {
      const [row] = await tx<{ id: string; user_id: string; business_name: string }[]>`
        SELECT id, user_id, business_name FROM owners ORDER BY created_at ASC LIMIT 1;
      `;
      return row;
    });
    if (!ownerRow) throw new Error("Owner seed tidak ditemukan di meseid_test");

    const realOwner: ChannelOwnerResolution = {
      ...makeOwner({ enabled: true, notify_owner: true, notify_channel: "auto" }),
      owner_id: ownerRow.id,
      user_id: ownerRow.user_id,
      business_name: ownerRow.business_name || "Meseid ID",
    };

    const testSender = `628519999${String(Date.now()).slice(-4)}`;
    const basePayload: InboundMessageInput = {
      ...makeCustomerPayload("Aku mau atur jadwal temu besok jam 13.00 siang apakah bisa?"),
      sender_id: testSender,
      sender_name: "Tester Booking PG",
      chat_id: `${testSender}@s.whatsapp.net`,
    };
    const notified: any[] = [];

    try {
      const step1 = await ScheduleCustomerBookingExecutor.execute({
        owner: realOwner,
        payload: basePayload,
        userMessage: basePayload.text!,
        aiReply: "Baik kak.",
        aiSchedule: {
          action: "create",
          title: "Janemu temu - Besok jam 13.00 WIB",
          start_at: "2026-11-29T05:00:00.000Z",
          end_at: "2026-11-29T06:00:00.000Z",
        },
        deps: {
          txRunner: (fn) => withOwnerContext(realOwner.owner_id, realOwner.user_id, fn),
          availabilityChecker: async () => ({ available: true }),
        },
      });
      expect(step1.handled).toBe(true);
      expect(step1.replyText).toContain("Janji Temu");

      const draftCheck = await withOwnerContext(realOwner.owner_id, realOwner.user_id, async (tx) => {
        return await tx<{ typeof_val: string; status: string; service_name: string }[]>`
          SELECT jsonb_typeof(payload) AS typeof_val, status, payload->>'service_name' AS service_name
          FROM pending_actions
          WHERE owner_id = ${realOwner.owner_id}::uuid
            AND type = 'create_customer_booking'
            AND payload->>'origin_sender_id' = ${testSender}
          ORDER BY created_at DESC LIMIT 1;
        `;
      });
      expect(draftCheck[0]?.typeof_val).toBe("object");
      expect(draftCheck[0]?.status).toBe("pending");
      expect(draftCheck[0]?.service_name).toBe("Janji Temu");

      const step2 = await ScheduleCustomerBookingExecutor.tryProcessPendingFastPath({
        owner: realOwner,
        payload: { ...basePayload, text: "Ya" },
        userMessage: "Ya",
        deps: {
          txRunner: (fn) => withOwnerContext(realOwner.owner_id, realOwner.user_id, fn),
          availabilityChecker: async () => ({ available: true }),
          notifyOwner: async (p) => {
            notified.push(p);
            return { sentCount: 1 };
          },
        },
      });
      expect(step2.handled).toBe(true);
      expect(step2.replyText).toContain("menunggu konfirmasi");
      expect(notified.length).toBe(1);

      const dbVerify = await withOwnerContext(realOwner.owner_id, realOwner.user_id, async (tx) => {
        const [booking] = await tx<{ service_name: string; status: string }[]>`
          SELECT service_name, status FROM bookings
          WHERE owner_id = ${realOwner.owner_id}::uuid AND customer_phone = ${testSender}
          ORDER BY created_at DESC LIMIT 1;
        `;
        const [draft] = await tx<{ status: string }[]>`
          SELECT status FROM pending_actions
          WHERE owner_id = ${realOwner.owner_id}::uuid AND type = 'create_customer_booking'
            AND payload->>'origin_sender_id' = ${testSender}
          ORDER BY created_at DESC LIMIT 1;
        `;
        return { booking, draft };
      });
      expect(dbVerify.booking?.status).toBe("pending");
      expect(dbVerify.booking?.service_name).toBe("Janji Temu");
      expect(dbVerify.draft?.status).toBe("confirmed");
    } finally {
      await withOwnerContext(realOwner.owner_id, realOwner.user_id, async (tx) => {
        await tx`DELETE FROM bookings WHERE owner_id = ${realOwner.owner_id}::uuid AND customer_phone = ${testSender};`;
        await tx`DELETE FROM pending_actions WHERE owner_id = ${realOwner.owner_id}::uuid AND type = 'create_customer_booking' AND payload->>'origin_sender_id' = ${testSender};`;
      });
    }
  });
});
