import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import ExcelJS from "exceljs";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { PDFDocument } from "pdf-lib";
import { adminSql, withOwnerContext } from "../../../src/db/client";
import { MediaPreprocessor } from "../../../src/modules/chat/pipeline/media-preprocessor";
import {
  buildGeneralDocDocx,
} from "../../../src/modules/documents/general/doc-docx.builder";
import {
  renderGeneralDocPdf,
} from "../../../src/modules/documents/general/doc-pdf.renderer";
import {
  buildCanonicalSnapshot,
  createTemplateDocumentAction,
  downloadDocumentAction,
  extractInboundDocumentText,
  listDocumentsAction,
  patchDocumentFieldsLocked,
  revertDocumentVersionLocked,
} from "../../../src/modules/documents";
import {
  detectFinanceSkillTopics,
  executeFinanceMcpTool,
  processFinancePendingReply,
} from "../../../src/modules/finance";
import {
  assertSafeTestDatabase,
  cleanupTestOwnerFixture,
  createTestOwnerFixture,
  type TestOwnerFixture,
} from "../../helpers/test-db-guard";

describe("Fase 6 — General Business Documents, Snapshot Versioning, Redis Lock & Inbound Parser", () => {
  let ownerPro: TestOwnerFixture;
  let ownerOther: TestOwnerFixture;
  let tmpStorageRoot: string;
  const origRoot = process.env.DOCUMENT_STORAGE_ROOT;

  beforeAll(async () => {
    await assertSafeTestDatabase();
    tmpStorageRoot = await fs.mkdtemp(path.join(os.tmpdir(), "meseid-mcp6-"));
    process.env.DOCUMENT_STORAGE_ROOT = tmpStorageRoot;

    ownerPro = await createTestOwnerFixture("mcp6-pro");
    ownerOther = await createTestOwnerFixture("mcp6-other");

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

    for (const t of [ownerPro, ownerOther]) {
      if (!t) continue;
      await adminSql`DELETE FROM document_versions WHERE document_id IN (SELECT id FROM documents WHERE owner_id = ${t.ownerId}::uuid);`;
      await adminSql`DELETE FROM documents WHERE owner_id = ${t.ownerId}::uuid;`;
      await adminSql`DELETE FROM subscriptions WHERE owner_id = ${t.ownerId}::uuid;`;
      await cleanupTestOwnerFixture(t);
    }
    if (tmpStorageRoot) await fs.rm(tmpStorageRoot, { recursive: true, force: true });
  });

  it("TC-MCP-58 & 59: Concurrent PATCH di bawah Redis Lock per document_id + Revert non-destruktif v1..v4", async () => {
    const created = await withOwnerContext(ownerPro.ownerId, ownerPro.userId, (tx) =>
      createTemplateDocumentAction(tx, ownerPro.ownerId, {
        templateKey: "invoice",
        outputFormat: "pdf",
        fields: {
          docNumber: "INV-2026-001",
          issueDate: "2026-11-01",
          dueDate: "2026-11-10",
          recipient: { name: "CV Sinar Abadi", phone: "08123456789" },
          items: [{ name: "Jasa Konsultasi Pajak", qty: 2, unitPrice: 150000 }],
          discount: 0,
          paymentStatus: "unpaid",
        },
      })
    );
    expect(created.versionNo).toBe(1);
    expect(created.snapshot.totalAmount).toBe(300000);

    // Dua PATCH paralel pada document_id yang sama -> ter-serialisasi berurutan menjadi v2 & v3
    const [resA, resB] = await Promise.all([
      patchDocumentFieldsLocked(ownerPro.ownerId, ownerPro.userId, {
        documentId: created.documentId,
        fields: { paymentStatus: "paid", notes: "Lunas via transfer BCA" },
      }),
      patchDocumentFieldsLocked(ownerPro.ownerId, ownerPro.userId, {
        documentId: created.documentId,
        fields: { dueDate: "2026-11-25", discount: 25000 },
      }),
    ]);

    const versions = [resA.versionNo, resB.versionNo].sort((a, b) => a - b);
    expect(versions).toEqual([2, 3]);

    const latestAfterParallel = resA.versionNo === 3 ? resA : resB;
    expect(latestAfterParallel.snapshot.paymentStatus).toBe("paid");
    expect(latestAfterParallel.snapshot.dueDate).toBe("2026-11-25");
    expect(latestAfterParallel.snapshot.discount).toBe(25000);
    expect(latestAfterParallel.snapshot.totalAmount).toBe(275000);
    expect((latestAfterParallel.diffSummary || []).length).toBeGreaterThan(0);

    // TC-MCP-59: Revert ke v1 menciptakan v4 baru TANPA menimpa/menghapus v2 & v3
    const reverted = await revertDocumentVersionLocked(ownerPro.ownerId, ownerPro.userId, {
      documentId: created.documentId,
      targetVersionNo: 1,
    });
    expect(reverted.versionNo).toBe(4);
    expect(reverted.revertedFromVersion).toBe(1);
    expect(reverted.snapshot.paymentStatus).toBe("unpaid");
    expect(reverted.snapshot.totalAmount).toBe(300000);

    // Pastikan seluruh versi v1..v4 ada dan v2 & v3 masih bisa diunduh
    const listed = await withOwnerContext(ownerPro.ownerId, ownerPro.userId, async (tx) => {
      const docs = await listDocumentsAction(tx, ownerPro.ownerId, { kind: "invoice" });
      const v2File = await downloadDocumentAction(tx, ownerPro.ownerId, created.documentId, 2);
      const v3File = await downloadDocumentAction(tx, ownerPro.ownerId, created.documentId, 3);
      return { doc: docs.find((d: any) => d.id === created.documentId), v2File, v3File };
    });

    expect(listed.doc.versions.map((v: any) => v.version_no)).toEqual([4, 3, 2, 1]);
    expect(Buffer.from(listed.v2File.bytes).subarray(0, 4).toString()).toBe("%PDF");
    expect(Buffer.from(listed.v3File.bytes).subarray(0, 4).toString()).toBe("%PDF");

    // Cross-tenant RLS isolation: ownerOther dilarang patch/revert dokumen ownerPro
    await expect(
      patchDocumentFieldsLocked(ownerOther.ownerId, ownerOther.userId, {
        documentId: created.documentId,
        fields: { notes: "Hack" },
      })
    ).rejects.toThrow(/tidak ditemukan/i);
  });

  it("TC-MCP-60: Inbound Reader Deterministik (.pdf teks, .docx, .xlsx) vs Scan/Image Vision fallback", async () => {
    const snap = buildCanonicalSnapshot(
      "quotation",
      {
        docNumber: "QUO-2026-777",
        issueDate: "2026-11-18",
        recipient: { name: "PT Nusantara Maju" },
        items: [{ name: "Langganan Enterprise", qty: 3, unitPrice: 500000 }],
      },
      "Warung Digital"
    );

    // 1. PDF teks deterministik
    const pdfBytes = await renderGeneralDocPdf(snap, 1);
    const pdfRes = await extractInboundDocumentText({
      buffer: pdfBytes,
      mimeType: "application/pdf",
      fileName: "penawaran.pdf",
    });
    expect(pdfRes.ok).toBe(true);
    expect(pdfRes.method).toBe("deterministic");
    expect(pdfRes.requiresVisionOcr).toBe(false);
    expect(pdfRes.extractedText).toContain("QUO-2026-777");
    expect(pdfRes.extractedText).toContain("PT Nusantara Maju");

    // 2. DOCX deterministik via mammoth
    const docxBytes = buildGeneralDocDocx(snap, 1);
    const docxRes = await extractInboundDocumentText({
      buffer: docxBytes,
      mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      fileName: "penawaran.docx",
    });
    expect(docxRes.ok).toBe(true);
    expect(docxRes.method).toBe("deterministic");
    expect(docxRes.requiresVisionOcr).toBe(false);
    expect(docxRes.extractedText).toContain("QUO-2026-777");
    expect(docxRes.extractedText).toContain("Langganan Enterprise");

    // 3. XLSX deterministik via ExcelJS -> tabel Markdown
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Penjualan");
    ws.addRow(["Produk", "Qty", "Harga"]);
    ws.addRow(["Kopi Susu", 12, 18000]);
    const xlsxBuf = Buffer.from((await wb.xlsx.writeBuffer()) as ArrayBuffer);
    const xlsxRes = await extractInboundDocumentText({
      buffer: xlsxBuf,
      mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      fileName: "rekap.xlsx",
    });
    expect(xlsxRes.ok).toBe(true);
    expect(xlsxRes.method).toBe("deterministic");
    expect(xlsxRes.requiresVisionOcr).toBe(false);
    expect(xlsxRes.extractedText).toContain("| Produk | Qty | Harga |");
    expect(xlsxRes.extractedText).toContain("| Kopi Susu | 12 | 18000 |");

    // 4. PDF hasil scan kosong + Image -> harus jatuh ke Vision fallback
    const blankPdf = await PDFDocument.create();
    blankPdf.addPage([400, 400]);
    const blankPdfBytes = await blankPdf.save();
    const scanRes = await extractInboundDocumentText({
      buffer: blankPdfBytes,
      mimeType: "application/pdf",
      fileName: "scan-nota.pdf",
    });
    expect(scanRes.method).toBe("vision_fallback");
    expect(scanRes.requiresVisionOcr).toBe(true);

    const imgRes = await extractInboundDocumentText({
      buffer: Buffer.from([1, 2, 3]),
      mimeType: "image/jpeg",
      fileName: "nota.jpg",
    });
    expect(imgRes.method).toBe("vision_fallback");
    expect(imgRes.requiresVisionOcr).toBe(true);

    // 5. MediaPreprocessor pada model text-only (supports_vision: false):
    // .docx deterministik tetap lolos ke rawUserMessage; PDF scan meminta model Vision!
    const textOnlyPreset: any = { display_name: "Text Standard", supports_audio: false, supports_vision: false };
    const prepDocx = await MediaPreprocessor.preprocess({
      payload: {
        channel: "whatsapp",
        bot_id: "b1",
        external_message_id: "m1",
        sender_id: "s1",
        sender_name: "Owner",
        chat_id: "c1",
        chat_type: "private",
        message_type: "document",
        text: "Tolong rangkum penawaran ini",
        attachments: [
          {
            file_type: "document",
            file_name: "penawaran.docx",
            mime_type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            data_base64: Buffer.from(docxBytes).toString("base64"),
          },
        ],
        timestamp: Date.now(),
      },
      preset: textOnlyPreset,
      isOwner: true,
      isPro: true,
      initialText: "Tolong rangkum penawaran ini",
    });
    expect(prepDocx.earlyResponse).toBeUndefined();
    expect(prepDocx.rawUserMessage).toContain("[EKSTRAK DOKUMEN DETERMINISTIK (DOCX");
    expect(prepDocx.rawUserMessage).toContain("QUO-2026-777");

    // Akun Free tidak boleh memproses lampiran dokumen melalui MediaPreprocessor
    const prepDocxFree = await MediaPreprocessor.preprocess({
      payload: {
        channel: "whatsapp",
        bot_id: "b1",
        external_message_id: "m1-free",
        sender_id: "s1-free",
        sender_name: "Owner Free",
        chat_id: "c1-free",
        chat_type: "private",
        message_type: "document",
        text: "Tolong rangkum penawaran ini",
        attachments: [
          {
            file_type: "document",
            file_name: "penawaran.docx",
            mime_type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            data_base64: Buffer.from(docxBytes).toString("base64"),
          },
        ],
        timestamp: Date.now(),
      },
      preset: textOnlyPreset,
      isOwner: true,
      isPro: false,
      initialText: "Tolong rangkum penawaran ini",
    });
    expect(prepDocxFree.earlyResponse?.reply_text).toContain("Paket Pro");
  });

  it("3-Tool MCP doc_* (doc_create_from_template, doc_patch_or_revert, doc_list_or_read) & Dynamic Skill 05", async () => {
    const skillDetect = detectFinanceSkillTopics({
      userMessage: "Buatkan invoice PDF untuk Toko Melati",
    });
    expect(skillDetect.shouldInject).toBe(true);
    expect(skillDetect.selectedSkills).toContain("skill-05-dokumen-umum.md");

    const ownerCtx = {
      ownerId: ownerPro.ownerId,
      userId: ownerPro.userId,
      persona: "assistant" as const,
      isVerifiedOwner: true,
      channel: "whatsapp" as const,
      chatId: "628111",
      senderId: "628111",
    };

    // Blocked in admin mode
    const adminBlocked = await executeFinanceMcpTool(
      { ...ownerCtx, persona: "admin" },
      {
        tool: "doc_create_from_template",
        args: { templateKey: "receipt", fields: { recipientName: "Budi", items: [{ name: "DP", qty: 1, unitPrice: 50000 }] } },
      }
    );
    expect(adminBlocked.blockedReason).toBe("ADMIN_PERSONA");

    // Blocked on non-Pro tenant
    const freeBlocked = await executeFinanceMcpTool(
      { ...ownerCtx, ownerId: ownerOther.ownerId, userId: ownerOther.userId },
      {
        tool: "doc_list_or_read",
        args: {},
      }
    );
    expect(freeBlocked.blockedReason).toBe("PRO_REQUIRED");

    // Create via MCP tool (2-step confirmation -> "Ya")
    const createDraft = await executeFinanceMcpTool(ownerCtx, {
      tool: "doc_create_from_template",
      args: {
        templateKey: "receipt",
        outputFormat: "pdf",
        fields: {
          docNumber: "KWT-2026-09",
          recipient: { name: "Toko Melati" },
          items: [{ name: "Pembayaran Katering", qty: 1, unitPrice: 450000 }],
        },
      },
    });
    expect(createDraft.handled).toBe(true);
    expect(createDraft.requiresConfirmation).toBe(true);

    const created = await processFinancePendingReply(ownerCtx, "Ya");
    expect(created?.handled).toBe(true);
    expect(created?.attachments?.length).toBe(1);
    expect(created?.attachments?.[0]?.file_name).toContain(".pdf");
    const docId = created!.resultData.documentId;

    // Patch via MCP tool (2-step confirmation -> "Yes") -> v2
    const patchDraft = await executeFinanceMcpTool(ownerCtx, {
      tool: "doc_patch_or_revert",
      args: { documentId: docId, mode: "patch", fields: { notes: "Sudah diterima tunai" } },
    });
    expect(patchDraft.handled).toBe(true);
    expect(patchDraft.requiresConfirmation).toBe(true);

    const patched = await processFinancePendingReply(ownerCtx, "Yes");
    expect(patched?.handled).toBe(true);
    expect(patched?.resultData.versionNo).toBe(2);
    expect(patched?.attachments?.length).toBe(1);

    // Read via MCP tool
    const read = await executeFinanceMcpTool(ownerCtx, {
      tool: "doc_list_or_read",
      args: { documentId: docId },
    });
    expect(read.handled).toBe(true);
    expect(read.replyText).toContain("v2");

    // Verifikasi Kuitansi PDF resmi memuat Terbilang, Sudah Terima Dari, Metode & Tanda Tangan
    const { extractText } = await import("unpdf");
    const receiptPdf = await renderGeneralDocPdf(
      buildCanonicalSnapshot(
        "receipt",
        {
          docNumber: "KWT-2026-09",
          paymentMethod: "Transfer Bank",
          recipient: { name: "Toko Melati" },
          items: [{ name: "Pembayaran Katering", qty: 1, unitPrice: 450000 }],
        },
        "Warung Nusantara"
      ),
      1
    );
    const parsedPdf = await extractText(receiptPdf);
    const receiptText = Array.isArray(parsedPdf.text) ? parsedPdf.text.join("\n") : parsedPdf.text;
    expect(receiptText).toContain("SUDAH TERIMA DARI:");
    expect(receiptText).toContain("UANG SEJUMLAH (TERBILANG):");
    expect(receiptText).toContain("Empat Ratus Lima Puluh Ribu Rupiah");
    expect(receiptText).toContain("LUNAS");
    expect(receiptText).toContain("Transfer Bank");
    expect(receiptText).toContain("Penerima Pembayaran,");
  });
});
