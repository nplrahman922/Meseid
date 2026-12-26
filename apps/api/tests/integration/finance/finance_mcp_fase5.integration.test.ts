import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { adminSql, withOwnerContext } from "../../../src/db/client";
import { FinanceChatOrchestrator } from "../../../src/modules/chat/pipeline/finance-chat.orchestrator";
import { WebSearchToolsBuilder } from "../../../src/adapters/ai/client/web-search-tools.builder";
import {
  detectFinanceSkillTopics,
  executeFinanceMcpTool,
  processFinancePendingReply,
  sanitizeFinanceHallucinationReply,
  syncOwnerWorkspaceAllSheets,
  validateFinanceMcpCall,
} from "../../../src/modules/finance";
import { FINANCE_WORKBOOK_BLUEPRINTS } from "../../../src/modules/finance/sheets/finance-blueprints.registry";
import { inferRecordAccountCodes } from "../../../src/modules/finance/mcp/mcp-account-inference.helper";
import {
  assetScheduleFormulaBuilder,
  buildReportsAndTaxRows,
} from "../../../src/modules/finance/sync/sheet-projection-builders.helper";
import {
  assertSafeTestDatabase,
  cleanupTestOwnerFixture,
  createTestOwnerFixture,
  type TestOwnerFixture,
} from "../../helpers/test-db-guard";

describe("Fase 5 — AI MCP 7 Tools, Dynamic Skills, 3-Key Auth Gate, OCR & Disambiguasi", () => {
  let ownerFree: TestOwnerFixture;
  let ownerPro: TestOwnerFixture;
  let tmpStorageRoot: string;
  const origRoot = process.env.DOCUMENT_STORAGE_ROOT;

  beforeAll(async () => {
    await assertSafeTestDatabase();
    tmpStorageRoot = await fs.mkdtemp(path.join(os.tmpdir(), "meseid-mcp5-"));
    process.env.DOCUMENT_STORAGE_ROOT = tmpStorageRoot;

    const runId = Date.now();
    ownerFree = await createTestOwnerFixture("mcp5-free", `mcp5f-${runId}@test.local`, "kuliner");
    ownerPro = await createTestOwnerFixture("mcp5-pro", `mcp5p-${runId}@test.local`, "kuliner");

    await adminSql`
      INSERT INTO subscriptions (owner_id, plan_id, status, current_period_end)
      SELECT ${ownerPro.ownerId}::uuid, id, 'active', now() + interval '30 days'
      FROM plans WHERE name = 'pro'
      ON CONFLICT (owner_id) DO UPDATE SET plan_id = EXCLUDED.plan_id, status = 'active', current_period_end = EXCLUDED.current_period_end;
    `;
  });

  afterAll(async () => {
    if (origRoot === undefined) delete process.env.DOCUMENT_STORAGE_ROOT;
    else process.env.DOCUMENT_STORAGE_ROOT = origRoot;

    for (const t of [ownerFree, ownerPro]) {
      if (!t) continue;
      await adminSql`DELETE FROM pending_actions WHERE owner_id = ${t.ownerId}::uuid;`;
      await adminSql`DELETE FROM document_versions WHERE document_id IN (SELECT id FROM documents WHERE owner_id = ${t.ownerId}::uuid);`;
      await adminSql`DELETE FROM documents WHERE owner_id = ${t.ownerId}::uuid;`;
      await adminSql`DELETE FROM transaction_evidences WHERE owner_id = ${t.ownerId}::uuid;`;
      await adminSql`DELETE FROM buku_pembantu WHERE owner_id = ${t.ownerId}::uuid;`;
      await adminSql`DELETE FROM jurnal_umum WHERE owner_id = ${t.ownerId}::uuid;`;
      await adminSql`DELETE FROM parties WHERE owner_id = ${t.ownerId}::uuid;`;
      await adminSql`DELETE FROM subscriptions WHERE owner_id = ${t.ownerId}::uuid;`;
      await cleanupTestOwnerFixture(t);
    }
    if (tmpStorageRoot) await fs.rm(tmpStorageRoot, { recursive: true, force: true });
  });

  it("TC-MCP-08..12 & 14: Gerbang 3 Kunci (admin, non-owner grup, free vs pro aktif)", async () => {
    const ownerResPro: any = { owner_id: ownerPro.ownerId, user_id: ownerPro.userId, business_name: "Kafe Pro", business_type: "kuliner" };
    const ownerResFree: any = { owner_id: ownerFree.ownerId, user_id: ownerFree.userId, business_name: "Kafe Free", business_type: "kuliner" };

    // TC-MCP-08 & 09: Mode admin (pelanggan maupun owner test toko) -> skill TIDAK disuntik & tool ditolak
    const prepAdmin = await FinanceChatOrchestrator.prepareContext({
      owner: ownerResPro,
      persona: "admin",
      isVerifiedOwnerSender: true,
      chatId: "628111@s.whatsapp.net",
      userMessage: "Catat beli bahan 50rb",
    });
    expect(prepAdmin.injectedFinanceSkills).toBeUndefined();

    // TC-MCP-14: Prompt injection mode admin panggil finance_query_report -> ditolak ADMIN_PERSONA
    const injAttempt = await executeFinanceMcpTool(
      { ownerId: ownerPro.ownerId, userId: ownerPro.userId, persona: "admin", isVerifiedOwner: true, channel: "whatsapp", chatId: "c1", senderId: "s1" },
      { tool: "finance_query_report", args: { reportType: "laba_rugi" } }
    );
    expect(injAttempt.blockedReason).toBe("ADMIN_PERSONA");

    // TC-MCP-10 (Opsi 1 Full Parity Persona): Grup/chat mode assistant pada akun Pro -> pengirim tim/non-owner juga mendapat akses penuh MCP Keuangan
    const prepAssistantTeamPro = await FinanceChatOrchestrator.prepareContext({
      owner: ownerResPro,
      persona: "assistant",
      isVerifiedOwnerSender: false,
      chatId: "120363000@g.us",
      userMessage: "Berapa omzet dan SPT PP 55 kita tahun ini?",
    });
    expect(prepAssistantTeamPro.blockedReason).toBeUndefined();
    expect(prepAssistantTeamPro.injectedFinanceSkills).toBeDefined();
    expect(prepAssistantTeamPro.financeTools?.length).toBe(10);

    // TC-MCP-10b: Grup/chat mode assistant pada akun Free (pengirim non-owner) -> tetap ditolak PRO_REQUIRED
    const prepAssistantTeamFree = await FinanceChatOrchestrator.prepareContext({
      owner: ownerResFree,
      persona: "assistant",
      isVerifiedOwnerSender: false,
      chatId: "120363000@g.us",
      userMessage: "Berapa omzet dan SPT PP 55 kita tahun ini?",
    });
    expect(prepAssistantTeamFree.blockedReason).toBe("PRO_REQUIRED");
    expect(prepAssistantTeamFree.injectedFinanceSkills).toBeUndefined();

    // TC-MCP-11: Verified Owner paket Free -> ditolak PRO_REQUIRED + pesan upgrade Pro
    const prepFree = await FinanceChatOrchestrator.prepareContext({
      owner: ownerResFree,
      persona: "assistant",
      isVerifiedOwnerSender: true,
      chatId: "628222@s.whatsapp.net",
      userMessage: "Ekspor laporan laba rugi PDF Oktober",
    });
    expect(prepFree.blockedReason).toBe("PRO_REQUIRED");
    expect(prepFree.earlyBlockReply).toContain("Pro");

    // TC-MCP-12: Verified Owner + Assistant + Pro -> skill & 7 tools aktif
    const prepPro = await FinanceChatOrchestrator.prepareContext({
      owner: ownerResPro,
      persona: "assistant",
      isVerifiedOwnerSender: true,
      chatId: "628111@s.whatsapp.net",
      userMessage: "Catat beli biji kopi 150rb kas",
    });
    expect(prepPro.injectedFinanceSkills).toContain("Skill 01");
    expect(prepPro.financeTools?.length).toBe(10);
  });

  it("TC-MCP-54..57: Dynamic skill injection hemat konteks, validator lintas model, multi-bahasa, & anti-halusinasi sel", async () => {
    // TC-MCP-54: Sapaan santai tidak menyuntikkan skill pembukuan
    const greeting = detectFinanceSkillTopics({ userMessage: "Halo bot, selamat pagi!" });
    expect(greeting.shouldInject).toBe(false);
    expect(greeting.selectedSkills.length).toBe(0);

    // TC-MCP-56: Multi-bahasa (ja & en) terdeteksi relevan
    const jaTopic = detectFinanceSkillTopics({ userMessage: "今日の経費を記録してください" });
    expect(jaTopic.shouldInject).toBe(true);
    expect(jaTopic.selectedSkills).toContain("skill-01-kas-jurnal.md");

    // TC-MCP-55: Validator sama untuk Native OpenAI tool_calls & Fallback JSON
    const nativeCall = validateFinanceMcpCall({
      function: {
        name: "finance_query_report",
        arguments: JSON.stringify({ reportType: "neraca", from: "2026-10-01", to: "2026-10-31" }),
      },
    });
    const fallbackJson = validateFinanceMcpCall({
      tool: "finance_query_report",
      args: { reportType: "neraca", from: "2026-10-01", to: "2026-10-31" },
    });
    expect(nativeCall.ok).toBe(true);
    expect(fallbackJson.ok).toBe(true);

    // TC-MCP-57: AI halusinasi koordinat sel diblokir/disanitasi
    const hall = sanitizeFinanceHallucinationReply({
      replyText: "Oke Bos, sudah saya ubah sel G9 di tab 'Buku_Kas'!F8.",
      executedByBackend: false,
    });
    expect(hall.sanitized).toBe(true);
    expect(hall.replyText).not.toContain("G9");

    // Regresi Foto Tanpa Nominal: validator menolak bersih & orchestrator tidak melempar error ke chat.service
    const missingAmountCall = validateFinanceMcpCall({
      tool: "finance_record_transaction",
      args: { description: "Foto screenshot error" },
    });
    expect(missingAmountCall.ok).toBe(false);

    const gracefulOutcome = await FinanceChatOrchestrator.executeAfterDiscussion({
      owner: { owner_id: ownerPro.ownerId, user_id: ownerPro.userId, business_name: "Kafe Pro", business_type: "kuliner" } as any,
      payload: {
        channel: "whatsapp",
        bot_id: ownerPro.waBotId,
        external_message_id: "wa-photo-nonreceipt-1",
        sender_id: ownerPro.ownerPhone,
        sender_name: "Owner",
        chat_id: "628111@s.whatsapp.net",
        chat_type: "private",
        message_type: "photo",
        timestamp: Date.now(),
      },
      persona: "assistant",
      isVerifiedOwnerSender: true,
      userMessage: "Ini kenapa error?",
      draftReply: "Gambar tersebut adalah tangkapan layar kendala pada dashboard, bukan struk transaksi.",
      aiResult: {
        reply: "Gambar tersebut adalah tangkapan layar kendala pada dashboard, bukan struk transaksi.",
        finance_mcp: { tool: "finance_record_transaction", args: { description: "Foto screenshot error" } },
      } as any,
    });
    expect(gracefulOutcome.handledByMcp).toBe(true);
    expect(gracefulOutcome.replyText).toContain("tangkapan layar");

    // Regresi WebSearchToolsBuilder mempertahankan MCP tools saat web search nonaktif
    const preserved = WebSearchToolsBuilder.applyForModel("google/gemini-2.5-flash", {
      model: "google/gemini-2.5-flash",
      messages: [],
      tools: [{ type: "function", function: { name: "finance_query_report", parameters: {} } }] as any,
    });
    expect(preserved.tools?.length).toBe(1);

    // Regresi fallback akun COA lintas business_type (mis. AI memilih 6104 padahal hanya 6102 aktif)
    // Sekaligus Verifikasi 2 Langkah wajib untuk tambah transaksi: Step 1 draft -> Step 2 "Ya" simpan
    const fallbackDraft = await executeFinanceMcpTool(
      {
        ownerId: ownerPro.ownerId,
        userId: ownerPro.userId,
        persona: "assistant",
        isVerifiedOwner: true,
        channel: "whatsapp",
        chatId: "628111@s.whatsapp.net",
        senderId: "628111",
      },
      {
        tool: "finance_record_transaction",
        args: {
          description: "Beli perlengkapan kasir",
          amount: 55000,
          debitAccountCode: "6999",
          creditAccountCode: "1101",
        },
      }
    );
    expect(fallbackDraft.handled).toBe(true);
    expect(fallbackDraft.requiresConfirmation).toBe(true);
    expect(fallbackDraft.replyText).toContain("Konfirmasi");
    expect(fallbackDraft.replyText).toContain("55.000");

    const fallbackConfirmed = await processFinancePendingReply(
      {
        ownerId: ownerPro.ownerId,
        userId: ownerPro.userId,
        persona: "assistant",
        isVerifiedOwner: true,
        channel: "whatsapp",
        chatId: "628111@s.whatsapp.net",
        senderId: "628111",
      },
      "Ya"
    );
    expect(fallbackConfirmed?.handled).toBe(true);
    expect(fallbackConfirmed?.replyText).toContain("Berhasil Dicatat");
    expect(fallbackConfirmed?.resultData?.id).toBeTruthy();

    // Regresi pembatalan tambah transaksi ("Batal") tidak menyentuh jurnal_umum
    const cancelDraft = await executeFinanceMcpTool(
      {
        ownerId: ownerPro.ownerId,
        userId: ownerPro.userId,
        persona: "assistant",
        isVerifiedOwner: true,
        channel: "whatsapp",
        chatId: "628111@s.whatsapp.net",
        senderId: "628111",
      },
      {
        tool: "finance_record_transaction",
        args: { description: "Transaksi batal", amount: 99000, debitAccountCode: "5101", creditAccountCode: "1101" },
      }
    );
    expect(cancelDraft.requiresConfirmation).toBe(true);
    const cancelledRes = await processFinancePendingReply(
      {
        ownerId: ownerPro.ownerId,
        userId: ownerPro.userId,
        persona: "assistant",
        isVerifiedOwner: true,
        channel: "whatsapp",
        chatId: "628111@s.whatsapp.net",
        senderId: "628111",
      },
      "Batal"
    );
    expect(cancelledRes?.handled).toBe(true);
    expect(cancelledRes?.replyText).toContain("Dibatalkan");

    // Verifikasi 2 langkah wajib untuk EDIT transaksi
    const updateDraft = await executeFinanceMcpTool(
      {
        ownerId: ownerPro.ownerId,
        userId: ownerPro.userId,
        persona: "assistant",
        isVerifiedOwner: true,
        channel: "whatsapp",
        chatId: "628111@s.whatsapp.net",
        senderId: "628111",
      },
      {
        tool: "finance_update_entry",
        args: {
          targetType: "journal",
          targetId: fallbackConfirmed!.resultData.id,
          newAmount: 60000,
          reason: "Revisi nominal perlengkapan",
        },
      }
    );
    expect(updateDraft.requiresConfirmation).toBe(true);
    expect(updateDraft.replyText).toContain("60.000");

    const updateConfirmed = await processFinancePendingReply(
      {
        ownerId: ownerPro.ownerId,
        userId: ownerPro.userId,
        persona: "assistant",
        isVerifiedOwner: true,
        channel: "whatsapp",
        chatId: "628111@s.whatsapp.net",
        senderId: "628111",
      },
      "Ya"
    );
    expect(updateConfirmed?.handled).toBe(true);
    expect(updateConfirmed?.replyText).toContain("60.000");

    // Verifikasi 2 langkah wajib untuk DELETE / REVERSE (bahkan jika confirmed:true dikirim AI, tetap minta konfirmasi dulu!)
    const deleteDraft = await executeFinanceMcpTool(
      {
        ownerId: ownerPro.ownerId,
        userId: ownerPro.userId,
        persona: "assistant",
        isVerifiedOwner: true,
        channel: "whatsapp",
        chatId: "628111@s.whatsapp.net",
        senderId: "628111",
      },
      {
        tool: "finance_delete_or_reverse",
        args: {
          journalId: updateConfirmed!.resultData.replacementJournal.id,
          reason: "Salah input tes",
          confirmed: true,
        },
      }
    );
    expect(deleteDraft.requiresConfirmation).toBe(true);
    expect(deleteDraft.replyText).toContain("Konfirmasi Pembatalan");

    const deleteConfirmed = await processFinancePendingReply(
      {
        ownerId: ownerPro.ownerId,
        userId: ownerPro.userId,
        persona: "assistant",
        isVerifiedOwner: true,
        channel: "whatsapp",
        chatId: "628111@s.whatsapp.net",
        senderId: "628111",
      },
      "Ya"
    );
    expect(deleteConfirmed?.handled).toBe(true);
    expect(deleteConfirmed?.resultData?.reversalJournalNumber).toBeTruthy();

    // Regresi Tes Live 21 Nov 2026:
    // A. Skill injector menyuntikkan edit tools untuk pesan "Aku mau edit transaksi tadi jadi 35k bisa?"
    const editSkill = detectFinanceSkillTopics({ userMessage: "Aku mau edit transaksi tadi jadi 35k bisa?" });
    expect(editSkill.shouldInject).toBe(true);
    expect(editSkill.selectedSkills).toContain("skill-02-utang-piutang-aset.md");

    // B. Beli buku tanpa debit/credit code -> otomatis 6102 (Beban) -> 1101 (Kas), BUKAN 1101 -> 4101
    //    serta konfirmasi lisan "Iya boleh-boleh." menyimpan transaksi dengan benar
    const bookCtx = {
      ownerId: ownerPro.ownerId,
      userId: ownerPro.userId,
      persona: "assistant" as const,
      isVerifiedOwner: true,
      channel: "whatsapp" as const,
      chatId: "628111@s.whatsapp.net",
      senderId: "628111",
    };
    const bookDraft = await executeFinanceMcpTool(bookCtx, {
      tool: "finance_record_transaction",
      args: { description: "Beli buku (7 pcs @ Rp 2.000)", amount: 14000 },
    });
    expect(bookDraft.requiresConfirmation).toBe(true);
    expect(bookDraft.replyText).toContain("6102");
    expect(bookDraft.replyText).toContain("1101");
    expect(bookDraft.replyText).not.toContain("4101");

    const bookConfirmed = await processFinancePendingReply(bookCtx, "Iya boleh-boleh.");
    expect(bookConfirmed?.handled).toBe(true);
    expect(bookConfirmed?.resultData?.journal_number).toBeTruthy();

    // C. Edit transaksi via legacy fallback payload (saat AI lupa panggil finance_update_entry):
    //    harus memicu konfirmasi edit (TIDAK boleh langsung insert transaksi baru!)
    const bridgedEdit = await FinanceChatOrchestrator.executeAfterDiscussion({
      owner: { owner_id: ownerPro.ownerId, user_id: ownerPro.userId, business_name: "Kafe Pro", business_type: "kuliner" } as any,
      payload: {
        channel: "whatsapp",
        bot_id: ownerPro.waBotId,
        external_message_id: "wa-edit-bridge-1",
        sender_id: ownerPro.ownerPhone,
        sender_name: "Owner",
        chat_id: "628111@s.whatsapp.net",
        chat_type: "private",
        message_type: "text",
        timestamp: Date.now(),
      },
      persona: "assistant",
      isVerifiedOwnerSender: true,
      userMessage: "Aku mau tadi kita beli buku tujuh buah tadi diubah nominalnya jadi 10.000",
      draftReply: "🧾 *Konfirmasi Perubahan Transaksi*\n\nKetik *Ya* untuk menyimpan perubahan",
      aiResult: {
        reply: "Draf diubah ke Rp 10.000",
        intent: "expense",
        schema_valid: true,
        transaction: { type: "expense", amount: 10000, category: "Operasional", notes: "Revisi: Beli buku tujuh buah" },
      } as any,
    });
    expect(bridgedEdit.handledByMcp).toBe(true);
    expect(bridgedEdit.disableLegacyBookkeeping).toBe(true);
    expect(bridgedEdit.replyText).toContain("14.000");
    expect(bridgedEdit.replyText).toContain("10.000");

    const bridgedEditConfirm = await processFinancePendingReply(bookCtx, "Ya");
    expect(bridgedEditConfirm?.handled).toBe(true);
    expect(bridgedEditConfirm?.resultData?.reversalJournalId).toBeTruthy();
    expect(bridgedEditConfirm?.resultData?.replacementJournal).toBeTruthy();

    // D. Halusinasi "Konfirmasi Perubahan Transaksi ... Ketik Ya" & "telah resmi dibatalkan" tanpa backend diblokir sanitizer
    const fakeConfirm = sanitizeFinanceHallucinationReply({
      replyText: "🧾 *Konfirmasi Perubahan Transaksi*\n\nKetik *Ya* untuk menyimpan perubahan atau *Batal*.",
      executedByBackend: false,
    });
    expect(fakeConfirm.sanitized).toBe(true);

    const fakeReset = sanitizeFinanceHallucinationReply({
      replyText: "Opsi 2 telah berhasil diproses. Seluruh transaksi pengeluaran pada sesi ini telah resmi dibatalkan (direset) menggunakan jurnal pembalik.",
      executedByBackend: false,
      blockFakeSaveClaims: true,
    });
    expect(fakeReset.sanitized).toBe(true);

    // E. Pemicu skill reset / pilih opsi dua selalu menyuntikkan skill-03
    const resetSkill = detectFinanceSkillTopics({ userMessage: "Aku pilih opsi dua untuk reset semua transaksi" });
    expect(resetSkill.shouldInject).toBe(true);
    expect(resetSkill.selectedSkills).toContain("skill-03-laporan-audit.md");

    // F. Bulk Reset 2-Langkah (resetAll: true -> pending -> "Ya" -> semua jurnal aktif dibalik)
    const resetDraft = await executeFinanceMcpTool(bookCtx, {
      tool: "finance_delete_or_reverse",
      args: { resetAll: true, reason: "Reset uji tes" },
    });
    expect(resetDraft.requiresConfirmation).toBe(true);
    expect(resetDraft.replyText).toContain("Konfirmasi Pembatalan");

    const resetDone = await processFinancePendingReply(bookCtx, "Ya");
    expect(resetDone?.handled).toBe(true);
    expect(resetDone?.resultData?.count).toBeGreaterThanOrEqual(1);
  });

  it("TC-MCP-22, 23, 31, 32, & Chat PDF Attachment: OCR hold -> Ya, Disambiguasi nomor 2, & Ekspor lampiran PDF", async () => {
    const proCtx = {
      ownerId: ownerPro.ownerId,
      userId: ownerPro.userId,
      persona: "assistant" as const,
      isVerifiedOwner: true,
      channel: "whatsapp" as const,
      chatId: "628999@s.whatsapp.net",
      senderId: "628999",
    };

    // 1. TC-MCP-23: Foto struk selisih (chat 200rb vs OCR 180rb) -> ditahan di pending_actions
    const ocrHold = await executeFinanceMcpTool(proCtx, {
      tool: "finance_record_transaction",
      args: {
        txDate: "2026-11-10",
        description: "Beli susu kafe",
        amount: 200000,
        claimedAmount: 200000,
        debitAccountCode: "5101",
        creditAccountCode: "1101",
        ocrReceipt: { receiptAmount: 180000, ocrConfidence: 0.92, merchantName: "Toko Susu" },
      },
    });
    expect(ocrHold.requiresConfirmation).toBe(true);
    expect(ocrHold.pendingActionId).toBeTruthy();

    // Owner membalas "Ya" -> diposting resmi & evidence menjadi verified_by_owner
    const ocrConfirm = await processFinancePendingReply(proCtx, "Ya");
    expect(ocrConfirm?.handled).toBe(true);
    expect(ocrConfirm?.resultData?.evidence?.verification_status).toBe("verified_by_owner");

    // 2. TC-MCP-31 & TC-MCP-32: Buat 2 utang Mesin Kopi berbeda tanggal (via konfirmasi Ya) -> lunasi nomor 2 saja
    const mk1Draft = await executeFinanceMcpTool(proCtx, {
      tool: "finance_record_transaction",
      args: {
        entryKind: "credit_subledger",
        txDate: "2026-11-10",
        description: "Beli Mesin Kopi #1",
        amount: 5000000,
        debitAccountCode: "1201",
        creditAccountCode: "2101",
        partyName: "PT Mesin Kopi",
        partyType: "supplier",
        dueDate: "2026-11-30",
      },
    });
    expect(mk1Draft.requiresConfirmation).toBe(true);
    await processFinancePendingReply(proCtx, "Ya");

    const mk2Draft = await executeFinanceMcpTool(proCtx, {
      tool: "finance_record_transaction",
      args: {
        entryKind: "credit_subledger",
        txDate: "2026-11-18",
        description: "Beli Mesin Kopi #2",
        amount: 5000000,
        debitAccountCode: "1201",
        creditAccountCode: "2101",
        partyName: "PT Mesin Kopi",
        partyType: "supplier",
        dueDate: "2026-12-10",
      },
    });
    expect(mk2Draft.requiresConfirmation).toBe(true);
    await processFinancePendingReply(proCtx, "Ya");

    const ambigSettle = await executeFinanceMcpTool(proCtx, {
      tool: "finance_record_transaction",
      args: { entryKind: "settle_subledger", description: "Lunasi utang mesin kopi", partyName: "PT Mesin Kopi" },
    });
    expect(ambigSettle.requiresDisambiguation).toBe(true);
    expect(ambigSettle.replyText).toContain("1.");
    expect(ambigSettle.replyText).toContain("2.");

    const chosenRes = await processFinancePendingReply(proCtx, "nomor 2");
    expect(chosenRes?.handled).toBe(true);
    expect(chosenRes?.resultData?.settled?.subledger?.status).toBe("paid");

    const checkRows = await withOwnerContext(ownerPro.ownerId, ownerPro.userId, (tx) =>
      tx<any[]>`
        SELECT ju.description, bp.status
        FROM buku_pembantu bp
        JOIN jurnal_baris jb ON jb.id = bp.journal_line_id
        JOIN jurnal_umum ju ON ju.id = jb.journal_id
        WHERE bp.owner_id = ${ownerPro.ownerId}::uuid
        ORDER BY ju.tx_date ASC, ju.created_at ASC;
      `
    );
    expect(checkRows[0].status).toBe("unpaid"); // Entri #1 tetap utuh
    expect(checkRows[1].status).toBe("paid"); // Hanya entri #2 yang terlunasi!

    // 3. Ekspor PDF via tool MCP -> konfirmasi 2 langkah -> "Ya" menghasilkan attachment siap kirim ke WA/Telegram
    const expDraft = await executeFinanceMcpTool(proCtx, {
      tool: "finance_export_period_report",
      args: { periodStart: "2026-11-01", periodEnd: "2026-11-30", format: "pdf" },
    });
    expect(expDraft.requiresConfirmation).toBe(true);
    expect(expDraft.pendingActionId).toBeDefined();

    const expChat = await processFinancePendingReply(proCtx, "Ya");
    expect(expChat?.handled).toBe(true);
    expect(expChat?.attachments?.length).toBe(1);
    expect(expChat?.attachments?.[0]?.mime_type).toBe("application/pdf");
    const rawPdfHead = Buffer.from(expChat!.attachments![0].data_base64, "base64").toString("ascii", 0, 5);
    expect(rawPdfHead).toBe("%PDF-");

    // 4. Auto-Sync Google Sheets (Template 01-04) — termasuk mode background (userId=null) — mendorong baris jurnal & tidak kena permission denied
    await adminSql`
      INSERT INTO finance_sheet_bindings (
        owner_id, fiscal_year, drive_root_folder_id, sheet_01_id, sheet_02_id, sheet_03_id, sheet_04_id, export_folder_id, binding_status
      )
      VALUES (${ownerPro.ownerId}::uuid, 2026, 'drv-root', 'ss-01', 'ss-02', 'ss-03', 'ss-04', 'exp-05', 'connected')
      ON CONFLICT (owner_id, fiscal_year) DO UPDATE SET binding_status = 'connected';
    `;

    const writtenRanges: string[] = [];
    const syncRes = await syncOwnerWorkspaceAllSheets(ownerPro.ownerId, null, 2026, {
      useInProcessLockOnly: true,
      resolveAuth: async () => ({ ok: true, data: { accessToken: "mock-token", email: "pro@test.local" } as any }),
      getFileMeta: async (_tok, id) => ({ ok: true, data: { id, name: id, mimeType: "application/vnd.google-apps.spreadsheet", trashed: false } }),
      getSpreadsheetMeta: async (_tok, id) => {
        const slot = id.endsWith("01") ? "01" : id.endsWith("02") ? "02" : id.endsWith("03") ? "03" : "04";
        const bp = FINANCE_WORKBOOK_BLUEPRINTS.find((b) => b.slot === slot)!;
        return {
          ok: true,
          data: {
            spreadsheetId: id,
            title: bp.fileTitlePrefix,
            sheets: bp.tabs.map((t) => ({ sheetId: t.sheetId, title: t.title })),
          },
        };
      },
      getValues: async (_tok, ssId, range) => {
        const slot = ssId.endsWith("01") ? "01" : ssId.endsWith("02") ? "02" : ssId.endsWith("03") ? "03" : "04";
        const bp = FINANCE_WORKBOOK_BLUEPRINTS.find((b) => b.slot === slot)!;
        const tabTitle = range.split("!")[0]!.replace(/^'+|'+$/g, "");
        const tab = bp.tabs.find((t) => t.title === tabTitle);
        if (range.includes("A5:Z5")) {
          return { ok: true, data: [tab ? tab.columns.map((c) => c.header) : []] };
        }
        return { ok: true, data: [] };
      },
      batchUpdateValues: async (_tok, _ssId, data) => {
        for (const d of data) writtenRanges.push(d.range);
        return { ok: true, data: { totalUpdatedCells: data.length } };
      },
      batchUpdateSheet: async () => ({ ok: true, data: { replies: [] } }),
      searchMetadata: async () => ({ ok: true, data: [] }),
    });
    expect(syncRes.status).toBe("synced");
    expect(syncRes.syncedRows).toBeGreaterThan(0);
    expect(writtenRanges.some((r) => r.includes("Data_Jurnal"))).toBe(true);
    expect(writtenRanges.some((r) => r.includes("Buku_Kas"))).toBe(true);

    // 5. Regresi: Setoran Modal via Bank (1102 / 3101) & Pencatatan Batch 3 Aset Tetap (1201 / 3101, 72 bulan)
    const modalBankDraft = await executeFinanceMcpTool(
      {
        ...proCtx,
        userMessage: "Masukin modal di rekening bank Mandiri sebesar 20 juta rupiah",
      },
      {
        tool: "finance_record_transaction",
        args: { description: "Setoran modal rekening Bank Mandiri", amount: 20000000, txType: "income" },
      }
    );
    expect(modalBankDraft.requiresConfirmation).toBe(true);
    expect(modalBankDraft.replyText).toContain("1102");
    expect(modalBankDraft.replyText).toContain("3101");
    await processFinancePendingReply(proCtx, "Batal");

    const multiAssetDraft = await executeFinanceMcpTool(
      {
        ...proCtx,
        userMessage: "Aset laptop 1 juta, komputer 6 juta, printer Epson 3 juta masuk modal penyusutan 6 tahun",
      },
      [
        {
          tool: "finance_record_transaction",
          args: {
            entryKind: "asset",
            description: "Laptop Asus X453MA (Server)",
            assetName: "Laptop Asus X453MA (Server)",
            amount: 1000000,
            usefulLifeMonths: 72,
          },
        },
        {
          tool: "finance_record_transaction",
          args: {
            entryKind: "asset",
            description: "Komputer Kerja",
            assetName: "Komputer Kerja",
            amount: 6000000,
            usefulLifeMonths: 72,
          },
        },
        {
          tool: "finance_record_transaction",
          args: {
            entryKind: "asset",
            description: "Printer Epson",
            assetName: "Printer Epson",
            amount: 3000000,
            usefulLifeMonths: 72,
          },
        },
      ]
    );
    expect(multiAssetDraft.requiresConfirmation).toBe(true);
    expect(multiAssetDraft.replyText).toContain("3 Transaksi/Aset");
    expect(multiAssetDraft.replyText).toContain("1201");
    expect(multiAssetDraft.replyText).toContain("3101");
    expect(multiAssetDraft.replyText).toContain("72 bln");

    const batchConfirmed = await processFinancePendingReply(proCtx, "Ya");
    expect(batchConfirmed?.handled).toBe(true);
    expect(batchConfirmed?.replyText).toContain("3 Transaksi/Aset Berhasil Dicatat");

    const savedAssets = await withOwnerContext(ownerPro.ownerId, ownerPro.userId, (tx) =>
      tx<{ asset_name: string; useful_life_months: number; account_code: string }[]>`
        SELECT fa.asset_name, fa.useful_life_months, a.code AS account_code
        FROM fixed_assets fa
        JOIN accounts a ON a.id = fa.account_id
        WHERE fa.owner_id = ${ownerPro.ownerId}::uuid
          AND fa.asset_name IN ('Laptop Asus X453MA (Server)', 'Komputer Kerja', 'Printer Epson')
        ORDER BY fa.acquisition_cost ASC;
      `
    );
    expect(savedAssets.length).toBe(3);
    expect(savedAssets.every((a) => a.account_code === "1201" && a.useful_life_months === 72)).toBe(true);

    // 6. Regresi Audit Laporan & Inferensi Akun:
    // - "kas tunai" dalam batch bersama "Bank BSI" tetap masuk 1101 (tidak tertimpa 1102)
    // - "Pembelian domain server" masuk 6102 beban operasional (bukan 1201 aset tetap)
    // - Formula in_ID memakai ';', Buku_Besar 8 kolom (+ No. Jurnal), Bulanan_Komparatif pakai baris dinamis
    const cashInMixed = inferRecordAccountCodes(
      { description: "Setoran modal awal kas tunai", txType: "income" },
      "Masukin modal awal kas tunai 7jt dan Bank BSI 18jt"
    );
    expect(cashInMixed.rawDebitCode).toBe("1101");
    expect(cashInMixed.rawCreditCode).toBe("3101");

    const domainItem = inferRecordAccountCodes(
      { description: "Pembelian domain server", amount: 300000, txType: "expense" },
      "Beli domain server 300 ribu"
    );
    expect(domainItem.entryKind).toBe("cash_or_journal");
    expect(domainItem.rawDebitCode).toBe("6102");
    expect(domainItem.rawCreditCode).toBe("1101");

    const idFormulas = assetScheduleFormulaBuilder(
      6,
      {
        acquisition_cost: "F",
        residual_value: "G",
        useful_life_months: "H",
        monthly_depreciation: "J",
        elapsed_months: "K",
        accumulated_depreciation: "L",
        book_value: "M",
      },
      "in_ID"
    );
    expect(idFormulas.find((f) => f.colKey === "monthly_depreciation")?.formula).toBe("=ROUND((F6-G6)/H6;0)");
    expect(idFormulas.find((f) => f.colKey === "accumulated_depreciation")?.formula).toBe("=ROUND(MIN(K6;H6)*J6;0)");

    const repRows = await withOwnerContext(ownerPro.ownerId, ownerPro.userId, (tx) =>
      buildReportsAndTaxRows(tx, ownerPro.ownerId, 2026, "in_ID")
    );
    expect(repRows.bukuBesar.length).toBeGreaterThan(0);
    expect(repRows.bukuBesar[0]!.length).toBe(8);
    expect(String(repRows.bukuBesar[0]![1])).toMatch(/^JU-/);
    expect(repRows.bulananKomparatif[1]![4]).toBe("=C7-D7");
    expect(repRows.tahunan12Bulan.length).toBeGreaterThan(0);

    // 7. Regresi LLM-First: Rincian aset/modal/jurnal lewat finance_query_report,
    // konfirmasi lisan via finance_confirm_pending tool, & inquiry tidak terblokir sanitizer
    const assetReport = await executeFinanceMcpTool(proCtx, {
      tool: "finance_query_report",
      args: { reportType: "aset" },
    });
    expect(assetReport.handled).toBe(true);
    expect(assetReport.replyText).toContain("Laptop Asus X453MA (Server)");
    expect(assetReport.replyText).toContain("Modal Pemilik (3101)");
    expect(assetReport.replyText).toContain("Transaksi Jurnal Aktif");

    const delStage = await executeFinanceMcpTool(proCtx, {
      tool: "finance_delete_or_reverse",
      args: { query: "Printer Epson", reason: "Tes konfirmasi lisan LLM-First" },
    });
    expect(delStage.requiresConfirmation).toBe(true);

    const naturalConfirmViaTool = await FinanceChatOrchestrator.executeAfterDiscussion({
      owner: {
        owner_id: ownerPro.ownerId,
        user_id: ownerPro.userId,
        business_name: "Kafe Pro",
        business_type: "kuliner",
      } as any,
      payload: {
        channel: "whatsapp",
        bot_id: ownerPro.waBotId,
        external_message_id: "wa-llm-confirm-1",
        sender_id: ownerPro.ownerPhone,
        sender_name: "Owner",
        chat_id: proCtx.chatId,
        chat_type: "private",
        message_type: "text",
        timestamp: Date.now(),
      },
      persona: "assistant",
      isVerifiedOwnerSender: true,
      userMessage: "Ya, tolong hapus transaksi itu.",
      draftReply: "Memproses pembatalan...",
      aiResult: {
        reply: "Memproses pembatalan...",
        intent: "general",
        schema_valid: true,
        finance_mcp: { tool: "finance_confirm_pending", args: { decision: "confirm" } },
      } as any,
    });
    expect(naturalConfirmViaTool.handledByMcp).toBe(true);
    expect(naturalConfirmViaTool.replyText).toContain("Dibatalkan");

    const detailQuestion = await FinanceChatOrchestrator.executeAfterDiscussion({
      owner: {
        owner_id: ownerPro.ownerId,
        user_id: ownerPro.userId,
        business_name: "Kafe Pro",
        business_type: "kuliner",
      } as any,
      payload: {
        channel: "whatsapp",
        bot_id: ownerPro.waBotId,
        external_message_id: "wa-inquiry-1",
        sender_id: ownerPro.ownerPhone,
        sender_name: "Owner",
        chat_id: proCtx.chatId,
        chat_type: "private",
        message_type: "text",
        timestamp: Date.now(),
      },
      persona: "assistant",
      isVerifiedOwnerSender: true,
      userMessage: "Oke, untuk detailnya seperti apa? Bisakah kamu detailkan?",
      draftReply: "Berikut detail posisi aset dan saldo usaha kita saat ini.",
      aiResult: {
        reply: "Berikut detail posisi aset dan saldo usaha kita saat ini.",
        intent: "inquiry",
        schema_valid: true,
      } as any,
    });
    expect(detailQuestion.replyText).not.toContain("belum ada transaksi yang benar-benar tersimpan");
  });
});
