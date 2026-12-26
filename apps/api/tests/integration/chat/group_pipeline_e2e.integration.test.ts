import { afterAll, beforeAll, describe, expect, it, spyOn } from "bun:test";
import { adminSql, withSystemContext } from "../../../src/db/client";
import { chatService } from "../../../src/modules/chat/chat.service";
import { AccessGate } from "../../../src/modules/chat/pipeline/access-gate";
import { BookkeepingPersister } from "../../../src/modules/chat/pipeline/bookkeeping-persister";
import { DiscussionOrchestrator } from "../../../src/modules/chat/pipeline/discussion-orchestrator";
import { isGroupTarget, resolveConversationThreadId } from "../../../src/modules/chat/pipeline/group-thread.util";
import { MemoryWindowReader } from "../../../src/modules/chat/pipeline/memory-window.reader";
import type { InboundMessageInput } from "../../../src/modules/chat/chat.schema";
import { upsertAccessRuleAction } from "../../../src/modules/owner/kanal/actions/upsert-access-rule.action";
import {
  assertSafeTestDatabase,
  cleanupTestOwnerFixture,
  createTestOwnerFixture,
  type TestOwnerFixture,
} from "../../helpers/test-db-guard";

describe("Group Pipeline End-to-End Verification (Isolated Test DB)", () => {
  let fixture: TestOwnerFixture;

  beforeAll(async () => {
    await assertSafeTestDatabase();
    fixture = await createTestOwnerFixture("e2e-grp");
  });

  afterAll(async () => {
    if (fixture) {
      await cleanupTestOwnerFixture(fixture);
    }
  });

  it("isGroupTarget & resolveConversationThreadId harus memisahkan thread supergroup vs DM", () => {
    expect(isGroupTarget({ chatType: "supergroup", chatId: "-100123456" })).toBe(true);
    expect(isGroupTarget({ chatType: "group", chatId: "120363@g.us" })).toBe(true);
    expect(isGroupTarget({ chatType: "private", chatId: "-100999" })).toBe(true);
    expect(isGroupTarget({ chatType: "private", chatId: "62812345" })).toBe(false);

    expect(
      resolveConversationThreadId({
        channel: "telegram",
        chat_type: "supergroup",
        chat_id: "-100777888999",
        sender_id: "12345",
      })
    ).toBe("-100777888999");

    expect(
      resolveConversationThreadId({
        channel: "whatsapp",
        chat_type: "private",
        chat_id: "62812345@s.whatsapp.net",
        sender_id: "62812345",
      })
    ).toBe("62812345");
  });

  it("harus mendeteksi supergroup dengan nama grup & mencegah false-positive reply antar manusia", async () => {
    const groupId = `-100${Date.now()}11`;
    const basePayload: InboundMessageInput = {
      channel: "telegram",
      bot_id: fixture.tgBotId,
      bot_username: "MeseidTestBot",
      external_message_id: `sg_msg_${Date.now()}_1`,
      sender_id: "9001001",
      sender_name: "Anggota A",
      chat_id: groupId,
      chat_type: "supergroup",
      chat_title: "Grup Reseller Meseid",
      message_type: "text",
      text: "Halo teman-teman",
      timestamp: Math.floor(Date.now() / 1000),
    };

    // 1. Auto-discovery mencatat target_name dari chat_title dan status awal disabled
    const firstEval = await AccessGate.evaluate(basePayload, fixture.ownerId);
    expect(firstEval.allowed).toBe(false);
    expect(firstEval.reason).toBe("new_group_discovered_pending_approval");

    const [createdRule] = await adminSql<any[]>`
      SELECT target_type, target_name, custom_label, status, trigger_mode
      FROM channel_access_rules
      WHERE owner_id = ${fixture.ownerId}::uuid AND target_id = ${groupId};
    `;
    expect(createdRule.target_type).toBe("group");
    expect(createdRule.target_name).toBe("Grup Reseller Meseid");
    expect(createdRule.status).toBe("disabled");
    expect(createdRule.trigger_mode).toBe("mention_or_reply");

    // 2. Partial update status='active' tidak boleh menimpa trigger_mode / custom_label
    const afterActivate = await withSystemContext((tx) =>
      upsertAccessRuleAction(tx, fixture.ownerId, {
        channel: "telegram",
        target_type: "group",
        target_id: groupId,
        status: "active",
      })
    );
    expect(afterActivate.status).toBe("active");
    expect(afterActivate.custom_label).toBe("Grup Usaha/Komunitas");
    expect(afterActivate.trigger_mode).toBe("mention_or_reply");

    // 3. Partial update trigger_mode='always' lalu kembalikan ke 'mention_or_reply' tetap menjaga status='active'
    const afterTriggerAlways = await withSystemContext((tx) =>
      upsertAccessRuleAction(tx, fixture.ownerId, {
        channel: "telegram",
        target_type: "group",
        target_id: groupId,
        trigger_mode: "always",
      })
    );
    expect(afterTriggerAlways.status).toBe("active");
    expect(afterTriggerAlways.trigger_mode).toBe("always");

    await withSystemContext((tx) =>
      upsertAccessRuleAction(tx, fixture.ownerId, {
        channel: "telegram",
        target_type: "group",
        target_id: groupId,
        trigger_mode: "mention_or_reply",
      })
    );

    // 4. Reply member ke member lain (is_reply_to_bot=false meski quoted_text ada) harus diabaikan
    const humanReply = await AccessGate.evaluate(
      {
        ...basePayload,
        external_message_id: `sg_msg_${Date.now()}_2`,
        quoted_text: "Besok kirim paket jam berapa?",
        is_reply_to_bot: false,
        is_bot_mentioned: false,
        text: "Jam 9 pagi ya bro",
      },
      fixture.ownerId
    );
    expect(humanReply.allowed).toBe(false);
    expect(humanReply.reason).toBe("group_message_not_mention_or_reply");

    // 5. Mention @bot_username harus mengizinkan pesan & memperbarui judul grup terbaru
    const botMention = await AccessGate.evaluate(
      {
        ...basePayload,
        external_message_id: `sg_msg_${Date.now()}_3`,
        chat_title: "Grup Reseller VIP",
        text: "@MeseidTestBot cek harga grosir",
        is_bot_mentioned: false,
        is_reply_to_bot: false,
      },
      fixture.ownerId
    );
    expect(botMention.allowed).toBe(true);

    const [refreshed] = await adminSql<{ target_name: string }[]>`
      SELECT target_name FROM channel_access_rules
      WHERE owner_id = ${fixture.ownerId}::uuid AND target_id = ${groupId};
    `;
    expect(refreshed.target_name).toBe("Grup Reseller VIP");
  });

  it("harus fail-closed ketika AccessGate mengalami error database", async () => {
    const res = await AccessGate.evaluate(
      {
        channel: "whatsapp",
        bot_id: fixture.waBotId,
        external_message_id: `err_${Date.now()}`,
        sender_id: "628123",
        chat_id: "120363999@g.us",
        chat_type: "group",
        message_type: "text",
        text: "Tes gagal db",
        timestamp: Math.floor(Date.now() / 1000),
      },
      "invalid-uuid-format"
    );

    expect(res.allowed).toBe(false);
    expect(res.reason).toBe("access_gate_error");
  });

  it("harus memproses pelanggaran moderasi lewat chatService.processInboundMessage & mencatat chat_logs", async () => {
    const waGroupId = `120363${Date.now()}22@g.us`;
    await adminSql`
      INSERT INTO channel_access_rules (
        owner_id, channel, target_type, target_id, target_name, status, persona_mode, trigger_mode
      )
      VALUES (
        ${fixture.ownerId}::uuid, 'whatsapp', 'group', ${waGroupId}, 'Grup Toko Umum', 'active', 'admin', 'mention_or_reply'
      );
    `;

    const msgId = `mod_e2e_${Date.now()}`;
    const res = await chatService.processInboundMessage({
      channel: "whatsapp",
      bot_id: fixture.waBotId,
      external_message_id: msgId,
      sender_id: "62877776666",
      sender_name: "Oknum",
      chat_id: waGroupId,
      chat_type: "group",
      message_type: "text",
      text: "Dasar penista agama!",
      timestamp: Math.floor(Date.now() / 1000),
    });

    expect(res.status).toBe("success");
    expect(res.reply_text).toContain("Peringatan untuk @Oknum");
    expect(res.reply_text).toContain("SARA");

    const [inbound] = await adminSql<{ status: string }[]>`
      SELECT status FROM inbound_messages
      WHERE channel = 'whatsapp' AND external_message_id = ${msgId};
    `;
    expect(inbound.status).toBe("done");

    const logs = await adminSql<{ intent: string }[]>`
      SELECT intent FROM chat_logs
      WHERE owner_id = ${fixture.ownerId}::uuid AND external_sender_id = '62877776666';
    `;
    expect(logs.some((l) => l.intent === "moderation_violation")).toBe(true);
  });

  it("harus memberikan hak asisten Opsi B pada grup mode assistant dan membatasi grup mode admin", async () => {
    const assistantGroupId = `120363${Date.now()}33@g.us`;
    const adminGroupId = `120363${Date.now()}34@g.us`;
    await adminSql`
      INSERT INTO channel_access_rules (
        owner_id, channel, target_type, target_id, target_name, status, persona_mode, trigger_mode
      )
      VALUES
        (${fixture.ownerId}::uuid, 'whatsapp', 'group', ${assistantGroupId}, 'Grup Internal Owner', 'active', 'assistant', 'always'),
        (${fixture.ownerId}::uuid, 'whatsapp', 'group', ${adminGroupId}, 'Grup Pelanggan Umum', 'active', 'admin', 'always');
    `;

    const discussionSpy = spyOn(DiscussionOrchestrator, "executeDiscussionLoop").mockResolvedValue({
      reply: "Baik, informasi dicatat.",
      roundsCount: 1,
      audit: { isValid: true, issues: [] } as any,
      aiResult: {
        reply_text: "Baik, informasi dicatat.",
        intent: "bookkeeping",
        sentiment: "neutral",
        summary: "Laporan pengeluaran grup",
        is_transaction: true,
        schema_valid: true,
        transactions: [
          {
            type: "expense",
            amount: 50000,
            description: "Beli kardus",
            category: "operasional",
            payment_method: "cash",
          },
        ],
      } as any,
    });
    const bookkeepingSpy = spyOn(BookkeepingPersister, "persistTransactions").mockResolvedValue(0);

    try {
      // A. Anggota grup mode assistant mendapatkan full role 'assistant' (Opsi B)
      await chatService.processInboundMessage({
        channel: "whatsapp",
        bot_id: fixture.waBotId,
        external_message_id: `opb_member_${Date.now()}`,
        sender_id: "62888800001",
        sender_name: "Anggota Tim",
        chat_id: assistantGroupId,
        chat_type: "group",
        message_type: "text",
        text: "Catat pengeluaran 50000 beli kardus",
        timestamp: Math.floor(Date.now() / 1000),
      });

      expect(bookkeepingSpy).toHaveBeenCalledTimes(1);
      expect(bookkeepingSpy.mock.calls[0][2]).toBe("assistant");

      // B. Anggota grup mode admin tetap terkunci ke role 'admin'
      await chatService.processInboundMessage({
        channel: "whatsapp",
        bot_id: fixture.waBotId,
        external_message_id: `admin_member_${Date.now()}`,
        sender_id: "62888800001",
        sender_name: "Pelanggan Grup",
        chat_id: adminGroupId,
        chat_type: "group",
        message_type: "text",
        text: "Catat pengeluaran 50000 beli kardus",
        timestamp: Math.floor(Date.now() / 1000),
      });

      expect(bookkeepingSpy).toHaveBeenCalledTimes(2);
      expect(bookkeepingSpy.mock.calls[1][2]).toBe("admin");
    } finally {
      discussionSpy.mockRestore();
      bookkeepingSpy.mockRestore();
    }
  });

  it("harus mengisolasi memori percakapan supergroup dari DM pengirim yang sama", async () => {
    const senderId = "5544332211";
    const supergroupId = `-100${Date.now()}99`;

    // Simpan pesan rahasia di DM pribadi
    await MemoryWindowReader.processUserMemory(
      {
        channel: "telegram",
        bot_id: fixture.tgBotId,
        external_message_id: `mem_dm_${Date.now()}`,
        sender_id: senderId,
        chat_id: senderId,
        chat_type: "private",
        message_type: "text",
        text: "RAHASIA_DM_PRIBADI",
        timestamp: Math.floor(Date.now() / 1000),
      },
      fixture.ownerId,
      false,
      "admin"
    );

    // Simpan pesan pertama di supergroup
    await MemoryWindowReader.processUserMemory(
      {
        channel: "telegram",
        bot_id: fixture.tgBotId,
        external_message_id: `mem_sg1_${Date.now()}`,
        sender_id: senderId,
        chat_id: supergroupId,
        chat_type: "supergroup",
        message_type: "text",
        text: "PERTANYAAN_SUPERGROUP_1",
        timestamp: Math.floor(Date.now() / 1000),
      },
      fixture.ownerId,
      false,
      "admin"
    );

    // Pesan kedua di supergroup hanya boleh melihat history supergroup, bukan DM
    const secondRead = await MemoryWindowReader.processUserMemory(
      {
        channel: "telegram",
        bot_id: fixture.tgBotId,
        external_message_id: `mem_sg2_${Date.now()}`,
        sender_id: senderId,
        chat_id: supergroupId,
        chat_type: "supergroup",
        message_type: "text",
        text: "PERTANYAAN_SUPERGROUP_2",
        timestamp: Math.floor(Date.now() / 1000),
      },
      fixture.ownerId,
      false,
      "admin"
    );

    const turnContents = secondRead.recentTurns.map((t) => t.content);
    expect(turnContents).toContain("PERTANYAAN_SUPERGROUP_1");
    expect(turnContents).not.toContain("RAHASIA_DM_PRIBADI");
  });

  it("harus menandai inbound_messages sebagai done saat diabaikan AccessGate & menolak false-positive @bot_lain", async () => {
    const groupId = `120363${Date.now()}44@g.us`;
    await adminSql`
      INSERT INTO channel_access_rules (
        owner_id, channel, target_type, target_id, target_name, status, persona_mode, trigger_mode
      )
      VALUES (
        ${fixture.ownerId}::uuid, 'whatsapp', 'group', ${groupId}, 'Grup Status Done', 'active', 'admin', 'mention_or_reply'
      );
    `;

    const msgId = `ignored_done_${Date.now()}`;
    const res = await chatService.processInboundMessage({
      channel: "whatsapp",
      bot_id: fixture.waBotId,
      external_message_id: msgId,
      sender_id: "62811223344",
      sender_name: "Member Grup",
      chat_id: groupId,
      chat_type: "group",
      message_type: "text",
      text: "Coba tanya ke @bot_lain ya bukan @bot sini",
      is_bot_mentioned: false,
      is_reply_to_bot: false,
      timestamp: Math.floor(Date.now() / 1000),
    });

    expect(res.status).toBe("ignored");
    expect(res.reason).toBe("group_message_not_mention_or_reply");

    const [inbound] = await adminSql<{ status: string }[]>`
      SELECT status FROM inbound_messages
      WHERE channel = 'whatsapp' AND external_message_id = ${msgId};
    `;
    expect(inbound.status).toBe("done");
  });
});
