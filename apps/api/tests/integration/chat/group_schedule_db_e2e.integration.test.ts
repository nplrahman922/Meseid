import { afterAll, beforeAll, describe, expect, it, spyOn } from "bun:test";
import { adminSql } from "../../../src/db/client";
import { GoogleCalendarClient } from "../../../src/adapters/google-calendar";
import { ContextLoader } from "../../../src/modules/chat/pipeline/context-loader";
import { ReplyFinalizer } from "../../../src/modules/chat/pipeline/reply-finalizer";
import { BookkeepingPersister } from "../../../src/modules/chat/pipeline/bookkeeping-persister";
import { ChatPersister } from "../../../src/modules/chat/pipeline/chat-persister";
import * as getGoogleStatusModule from "../../../src/modules/owner/jadwal/actions/get-google-status.action";
import type { ChannelOwnerResolution } from "../../../src/modules/chat/pipeline/owner-resolver";
import {
  assertSafeTestDatabase,
  cleanupTestOwnerFixture,
  createTestOwnerFixture,
  type TestOwnerFixture,
} from "../../helpers/test-db-guard";

describe("Fix #3 Opsi B Real PostgreSQL + RLS E2E (Group Schedule & Reminder Routing)", () => {
  let fixture: TestOwnerFixture;
  let ownerCtx: ChannelOwnerResolution;
  const spies: Array<{ mockRestore: () => void }> = [];

  beforeAll(async () => {
    await assertSafeTestDatabase();
    fixture = await createTestOwnerFixture("opb-db");
    ownerCtx = {
      owner_id: fixture.ownerId,
      user_id: fixture.userId,
      business_name: "Toko opb-db",
      business_type: "toko",
      owner_status: "active",
      owner_name: "Bos Naufal",
      owner_phone: fixture.ownerPhone,
      owner_timezone: "Asia/Makassar",
      assistant_persona_prompt: 'Panggil saya "Tuan Muda"',
    };
  });

  afterAll(async () => {
    while (spies.length > 0) spies.pop()?.mockRestore();
    if (fixture) {
      await adminSql`DELETE FROM reminders WHERE owner_id = ${fixture.ownerId}::uuid;`;
      await adminSql`DELETE FROM schedules WHERE owner_id = ${fixture.ownerId}::uuid;`;
      await adminSql`DELETE FROM pending_actions WHERE owner_id = ${fixture.ownerId}::uuid;`;
      await cleanupTestOwnerFixture(fixture);
    }
  });

  it("RLS + SQL E2E: Isolasi draf Anggota A vs B di grup, privasi judul DM, dan routing reminder grup vs DM", async () => {
    let gcalSeq = 0;
    spies.push(
      spyOn(getGoogleStatusModule, "getGoogleStatusAction").mockResolvedValue({
        connected: true,
        calendarId: "primary",
        scopes: ["https://www.googleapis.com/auth/calendar.events"],
        hasCalendarScope: true,
        lastSyncedAt: null,
      }),
      spyOn(GoogleCalendarClient, "queryFreeBusyDetailed").mockResolvedValue({ ok: true, data: [] } as any),
      spyOn(GoogleCalendarClient, "createCalendarEventDetailed").mockImplementation(async () => ({
        ok: true,
        data: { id: `gcal-opb-${Date.now()}-${++gcalSeq}` },
      }) as any),
      spyOn(BookkeepingPersister, "persistTransactions").mockResolvedValue(0),
      spyOn(ChatPersister, "persistAssistantResponse").mockResolvedValue(undefined)
    );

    const groupId = `120363${Date.now()}55@g.us`;
    const startA = new Date(Date.now() + 3 * 24 * 3600_000);
    const endA = new Date(startA.getTime() + 60 * 60_000);
    const startDm = new Date(Date.now() + 4 * 24 * 3600_000);
    const endDm = new Date(startDm.getTime() + 60 * 60_000);

    // 1. Anggota A membuat draf rapat di Grup Assistant
    const draftGroupRes = await ReplyFinalizer.finalizeAndPersist({
      owner: ownerCtx,
      payload: {
        channel: "whatsapp",
        bot_id: fixture.waBotId,
        external_message_id: `db_grp_draft_${Date.now()}`,
        sender_id: "62851111111",
        sender_name: "Zharif Aziz",
        chat_id: groupId,
        chat_type: "group",
        message_type: "text",
        text: "Jadwalkan Rapat Evaluasi Q4 besok jam 10 sampai 11",
        timestamp: Math.floor(Date.now() / 1000),
      },
      isOwner: true,
      isVerifiedOwnerSender: false,
      isGroup: true,
      persona: "assistant",
      userMessage: "Jadwalkan Rapat Evaluasi Q4 besok jam 10 sampai 11",
      rawReply: "Baik Zharif Aziz, berikut draf agendanya.",
      aiResult: {
        intent: "schedule",
        schedule: {
          action: "create",
          title: "Rapat Evaluasi Q4",
          start_at: startA.toISOString(),
          end_at: endA.toISOString(),
        },
      },
      startTimeMs: Date.now(),
    });
    expect(draftGroupRes.reply_text).toContain("Konfirmasi Draf Jadwal");
    expect(draftGroupRes.reply_text).toContain("Halo Zharif Aziz");

    // 2. Anggota B mengetik "Ya" di grup yang sama -> tidak boleh mengonfirmasi draf milik A
    const confirmByB = await ReplyFinalizer.finalizeAndPersist({
      owner: ownerCtx,
      payload: {
        channel: "whatsapp",
        bot_id: fixture.waBotId,
        external_message_id: `db_grp_conf_b_${Date.now()}`,
        sender_id: "62852222222",
        sender_name: "Rina Staf",
        chat_id: groupId,
        chat_type: "group",
        message_type: "text",
        text: "Ya",
        timestamp: Math.floor(Date.now() / 1000),
      },
      isOwner: true,
      isVerifiedOwnerSender: false,
      isGroup: true,
      persona: "assistant",
      userMessage: "Ya",
      rawReply: "Baik",
      aiResult: { intent: "schedule", schedule: { action: "confirm_pending" } },
      startTimeMs: Date.now(),
    });
    expect(confirmByB.reply_text).toContain("Belum Ada Draf Jadwal Aktif");

    // 3. Anggota A mengetik "Ya" -> tersimpan ke schedules & reminders mengarah ke grup WA (@g.us)
    const confirmByA = await ReplyFinalizer.finalizeAndPersist({
      owner: ownerCtx,
      payload: {
        channel: "whatsapp",
        bot_id: fixture.waBotId,
        external_message_id: `db_grp_conf_a_${Date.now()}`,
        sender_id: "62851111111",
        sender_name: "Zharif Aziz",
        chat_id: groupId,
        chat_type: "group",
        message_type: "text",
        text: "Ya",
        timestamp: Math.floor(Date.now() / 1000),
      },
      isOwner: true,
      isVerifiedOwnerSender: false,
      isGroup: true,
      persona: "assistant",
      userMessage: "Ya",
      rawReply: "Baik",
      aiResult: { intent: "schedule", schedule: { action: "confirm_pending" } },
      startTimeMs: Date.now(),
    });
    expect(confirmByA.reply_text).toContain("Jadwal Berhasil Dikonfirmasi");

    // 4. Owner membuat jadwal pribadi via DM -> reminders mengarah ke DM pribadi Owner
    await ReplyFinalizer.finalizeAndPersist({
      owner: ownerCtx,
      payload: {
        channel: "whatsapp",
        bot_id: fixture.waBotId,
        external_message_id: `db_dm_draft_${Date.now()}`,
        sender_id: fixture.ownerPhone,
        sender_name: "Bos Naufal",
        chat_id: fixture.ownerPhone,
        chat_type: "private",
        message_type: "text",
        text: "Jadwalkan Meeting Rahasia Investor lusa jam 14 sampai 15",
        timestamp: Math.floor(Date.now() / 1000),
      },
      isOwner: true,
      isVerifiedOwnerSender: true,
      isGroup: false,
      persona: "assistant",
      userMessage: "Jadwalkan Meeting Rahasia Investor lusa jam 14 sampai 15",
      rawReply: "Baik",
      aiResult: {
        intent: "schedule",
        schedule: {
          action: "create",
          title: "Meeting Rahasia Investor",
          start_at: startDm.toISOString(),
          end_at: endDm.toISOString(),
        },
      },
      startTimeMs: Date.now(),
    });

    await ReplyFinalizer.finalizeAndPersist({
      owner: ownerCtx,
      payload: {
        channel: "whatsapp",
        bot_id: fixture.waBotId,
        external_message_id: `db_dm_conf_${Date.now()}`,
        sender_id: fixture.ownerPhone,
        sender_name: "Bos Naufal",
        chat_id: fixture.ownerPhone,
        chat_type: "private",
        message_type: "text",
        text: "Ya",
        timestamp: Math.floor(Date.now() / 1000),
      },
      isOwner: true,
      isVerifiedOwnerSender: true,
      isGroup: false,
      persona: "assistant",
      userMessage: "Ya",
      rawReply: "Baik",
      aiResult: { intent: "schedule", schedule: { action: "confirm_pending" } },
      startTimeMs: Date.now(),
    });

    const schedRows = await adminSql<{ id: string; title: string; origin_chat_type: string | null; origin_chat_id: string | null; created_by_name: string | null }[]>`
      SELECT id, title, origin_chat_type, origin_chat_id, created_by_name
      FROM schedules
      WHERE owner_id = ${fixture.ownerId}::uuid
      ORDER BY created_at ASC;
    `;
    expect(schedRows.length).toBe(2);
    expect(schedRows[0]).toMatchObject({
      title: "Rapat Evaluasi Q4",
      origin_chat_type: "group",
      origin_chat_id: groupId,
      created_by_name: "Zharif Aziz",
    });
    expect(schedRows[1]).toMatchObject({
      title: "Meeting Rahasia Investor",
      origin_chat_type: "private",
      origin_chat_id: fixture.ownerPhone,
    });

    const remGroup = await adminSql<{ recipient: string }[]>`
      SELECT DISTINCT recipient FROM reminders WHERE schedule_id = ${schedRows[0].id}::uuid AND status = 'pending';
    `;
    expect(remGroup.map((r) => r.recipient)).toEqual([groupId]);

    const remDm = await adminSql<{ recipient: string }[]>`
      SELECT DISTINCT recipient FROM reminders WHERE schedule_id = ${schedRows[1].id}::uuid AND status = 'pending';
    `;
    expect(remDm.map((r) => r.recipient)).toEqual([fixture.ownerPhone]);

    // 5. ContextLoader grup menampilkan judul Rapat Evaluasi Q4, menyamarkan Meeting Rahasia Investor menjadi [TERISI]
    const loadedGroup = await ContextLoader.loadChatContext(ownerCtx, true, {
      isGroup: true,
      chatId: groupId,
      senderId: "62851111111",
    });
    expect(loadedGroup.knowledgeBaseContext).toContain("Rapat Evaluasi Q4");
    expect(loadedGroup.knowledgeBaseContext).toContain("[TERISI]");
    expect(loadedGroup.knowledgeBaseContext).not.toContain("Meeting Rahasia Investor");
  });
});
