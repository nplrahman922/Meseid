import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { existsSync } from "fs";
import fs from "node:fs/promises";
import os from "node:os";
import path, { join } from "path";
import { adminSql } from "../../../src/db/client";
import {
  BOOKING_LANGUAGE_REGISTRY,
  type SupportedBookingLang,
} from "../../../src/modules/chat/pipeline/booking-language.registry";
import {
  clearFinanceTemplateCache,
  renderFinanceMarkdownTemplate,
  type FinanceTemplateSection,
} from "../../../src/modules/finance/mcp/finance-template.loader";
import {
  renderLocalizedFinanceReply,
  resolveFinanceLocalization,
} from "../../../src/modules/finance/mcp/finance-reply-localizer";
import {
  executeFinanceMcpTool,
  isShortFinanceDecisionMessage,
  processFinancePendingReply,
} from "../../../src/modules/finance";
import {
  assertSafeTestDatabase,
  cleanupTestOwnerFixture,
  createTestOwnerFixture,
  type TestOwnerFixture,
} from "../../helpers/test-db-guard";

const REQUIRED_SECTIONS: FinanceTemplateSection[] = [
  "confirm_record",
  "confirm_settle",
  "confirm_update",
  "confirm_delete",
  "confirm_export",
  "confirm_doc_action",
  "confirm_tax_ntpn",
  "ocr_mismatch",
  "ocr_low_conf",
  "pending_cancelled",
  "pending_record_success",
  "pending_settle_success",
  "pending_update_success",
  "pending_delete_success",
  "pending_export_success",
  "pending_doc_success",
  "pending_tax_ntpn_success",
  "disambiguation_list",
  "kind_cash",
  "kind_credit",
  "kind_asset",
  "gate_admin",
  "gate_not_owner",
  "gate_pro_required",
];

describe("Finance MCP Confirmation Templates (12 World Languages & Hybrid Translator Parity)", () => {
  let ownerPro: TestOwnerFixture;
  let tmpStorageRoot: string;
  const origRoot = process.env.DOCUMENT_STORAGE_ROOT;

  beforeAll(async () => {
    await assertSafeTestDatabase();
    tmpStorageRoot = await fs.mkdtemp(path.join(os.tmpdir(), "meseid-fin12-"));
    process.env.DOCUMENT_STORAGE_ROOT = tmpStorageRoot;
    clearFinanceTemplateCache();
    const runId = Date.now();
    ownerPro = await createTestOwnerFixture("fin12-pro", `fin12p-${runId}@test.local`, "kuliner");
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
    if (ownerPro) {
      await adminSql`DELETE FROM document_versions WHERE document_id IN (SELECT id FROM documents WHERE owner_id = ${ownerPro.ownerId}::uuid);`;
      await adminSql`DELETE FROM documents WHERE owner_id = ${ownerPro.ownerId}::uuid;`;
      await adminSql`DELETE FROM pending_actions WHERE owner_id = ${ownerPro.ownerId}::uuid;`;
      await adminSql`DELETE FROM jurnal_umum WHERE owner_id = ${ownerPro.ownerId}::uuid;`;
      await adminSql`DELETE FROM subscriptions WHERE owner_id = ${ownerPro.ownerId}::uuid;`;
      await cleanupTestOwnerFixture(ownerPro);
    }
    if (tmpStorageRoot) await fs.rm(tmpStorageRoot, { recursive: true, force: true });
  });

  it("TC-FIN-MD-01: Provides all 12 world language packs in finance-templates and renders all 18 sections cleanly", () => {
    expect(BOOKING_LANGUAGE_REGISTRY.length).toBe(12);
    const dir = join(import.meta.dir, "../../../src/adapters/ai/prompts/finance-templates");

    for (const entry of BOOKING_LANGUAGE_REGISTRY) {
      expect(existsSync(join(dir, `${entry.code}.md`))).toBe(true);

      for (const sec of REQUIRED_SECTIONS) {
        const rendered = renderFinanceMarkdownTemplate(entry.code, sec, {
          warningBlock: "",
          txDate: "2026-11-20",
          description: "Beli Kopi",
          amount: "Rp 50.000",
          kindLabel: renderFinanceMarkdownTemplate(entry.code, "kind_cash"),
          debitLabel: "5101 — HPP",
          creditLabel: "1101 — Kas",
          extraLines: "",
          refCode: "JU-202611-0001",
          partyName: "PT Supplier",
          payAmount: "Rp 50.000",
          outstandingAmount: "Rp 0",
          detailLines: "• Rp 50.000 -> Rp 60.000",
          journalNumber: "JU-202611-0001",
          totalAmount: "Rp 50.000",
          reason: "Revisi",
          claimedAmount: "Rp 50.000",
          receiptAmount: "Rp 45.000",
          confidencePct: "62",
          settlementJournalNumber: "JU-202611-0002",
          status: "paid",
          summary: "JU-202611-0001 -> Rp 60.000",
          targetJournalNumber: "JU-202611-0001",
          reversalJournalNumber: "JU-202611-0003",
          count: "2",
          listLines: "1. A\n2. B",
          format: "PDF",
          periodStart: "2026-11-01",
          periodEnd: "2026-11-30",
          granularity: "monthly",
          versionNo: "1",
          driveLinks: "",
          actionTitle: "RECEIPT",
          templateLabel: "RECEIPT (PDF)",
          recipientName: "Budi",
          extraInfo: "",
          title: "RECEIPT KWT-001",
          monthNo: "11",
          taxYear: "2026",
          paymentStatus: "paid",
          ntpnInfo: "",
        });
        expect(rendered.length).toBeGreaterThan(2);
        expect(rendered).not.toContain("{{");
      }
    }
  });

  it("TC-FIN-MD-02: Auto-detects all 12 fast-path languages & falls back to LLM Translator for dialects", async () => {
    const samples: Array<[SupportedBookingLang, string]> = [
      ["id", "Tolong catat pengeluaran beli kopi hari ini"],
      ["en", "Please record expense coffee purchase today"],
      ["zh", "请记录今天购买咖啡的支出"],
      ["ja", "今日のコーヒー購入の支出を記録してください"],
      ["ar", "يرجى تسجيل مصروف شراء القهوة اليوم"],
      ["ko", "오늘 커피 구매 지출을 기록해 주세요"],
      ["es", "Por favor registrar gasto de café hoy"],
      ["fr", "Veuillez enregistrer cette dépense de café aujourd'hui"],
      ["de", "Bitte diese Ausgabe für Kaffee heute erfassen"],
      ["pt", "Por favor registrar despesa de café hoje"],
      ["ru", "Пожалуйста запишите расход на кофе сегодня"],
      ["hi", "कृपया आज कॉफी खरीदने का खर्च दर्ज करें"],
    ];

    for (const [expectedLang, text] of samples) {
      const plan = resolveFinanceLocalization({ responseLanguage: "auto", userMessage: text });
      expect(plan.mode).toBe("fast_path");
      expect(plan.fastLang).toBe(expectedLang);
    }

    let translatorCalled = false;
    const sunda = await renderLocalizedFinanceReply({
      section: "pending_cancelled",
      responseLanguage: "Bahasa Sunda",
      userMessage: "Batal weh",
      translatorFn: async (p) => {
        translatorCalled = true;
        expect(p.targetDirective).toBe("Bahasa Sunda");
        return "❌ *Aksi Dibatalkeun*\n\nMuhun, teu aya parobahan data pembukuan.";
      },
    });
    expect(translatorCalled).toBe(true);
    expect(sunda.text).toContain("Dibatalkeun");
  });

  it("TC-FIN-MD-03: Supports 12-language 2-step confirmation (Ya/Batal keywords & localized replies)", async () => {
    const confirmWords = ["Ya", "Yes", "确认", "はい", "네", "نعم", "हाँ", "Да", "Sí", "Oui", "Ja", "Sim"];
    const cancelWords = ["Batal", "Cancel", "取消", "キャンセル", "취소", "إلغاء", "रद्द", "Отмена", "Cancelar", "Annuler", "Abbrechen", "Não"];

    for (const w of [...confirmWords, ...cancelWords]) {
      expect(isShortFinanceDecisionMessage(w)).toBe(true);
    }

    // Uji alur penuh bahasa Jepang: draft -> confirm_record (ja) -> "はい" -> saved (ja)
    const jaCtx = {
      ownerId: ownerPro.ownerId,
      userId: ownerPro.userId,
      persona: "assistant" as const,
      isVerifiedOwner: true,
      channel: "whatsapp" as const,
      chatId: "628777@s.whatsapp.net",
      senderId: "628777",
      responseLanguage: "auto",
      userMessage: "今日のコーヒー購入を記録して",
    };

    const jaDraft = await executeFinanceMcpTool(jaCtx, {
      tool: "finance_record_transaction",
      args: { description: "コーヒー豆", amount: 85000, debitAccountCode: "5101", creditAccountCode: "1101" },
    });
    expect(jaDraft.requiresConfirmation).toBe(true);
    expect(jaDraft.replyText).toContain("取引記帳の確認");
    expect(jaDraft.replyText).toContain("85.000");

    const jaConfirm = await processFinancePendingReply({ ...jaCtx, userMessage: "はい" }, "はい");
    expect(jaConfirm?.handled).toBe(true);
    expect(jaConfirm?.replyText).toContain("取引を記録しました");

    // Uji bahasa Arab: draft -> "إلغاء" -> cancelled (ar)
    const arCtx = {
      ...jaCtx,
      chatId: "628778@s.whatsapp.net",
      userMessage: "تسجيل مصروف اليوم",
    };
    const arDraft = await executeFinanceMcpTool(arCtx, {
      tool: "finance_record_transaction",
      args: { description: "قهوة", amount: 40000, debitAccountCode: "5101", creditAccountCode: "1101" },
    });
    expect(arDraft.requiresConfirmation).toBe(true);
    expect(arDraft.replyText).toContain("تأكيد تسجيل المعاملة");

    const arCancel = await processFinancePendingReply({ ...arCtx, userMessage: "إلغاء" }, "إلغاء");
    expect(arCancel?.handled).toBe(true);
    expect(arCancel?.replyText).toContain("تم إلغاء الإجراء");

    // Uji 2 langkah bahasa Inggris pada ekspor laporan: "Please export November PDF report" -> "Yes"
    const enExpCtx = { ...jaCtx, chatId: "628779@s.whatsapp.net", userMessage: "Please export November PDF report" };
    const enExpDraft = await executeFinanceMcpTool(enExpCtx, {
      tool: "finance_export_period_report",
      args: { periodStart: "2026-11-01", periodEnd: "2026-11-30", format: "pdf" },
    });
    expect(enExpDraft.requiresConfirmation).toBe(true);
    expect(enExpDraft.replyText).toContain("Financial Report Export Confirmation");

    const enExpOk = await processFinancePendingReply({ ...enExpCtx, userMessage: "Yes" }, "Yes");
    expect(enExpOk?.handled).toBe(true);
    expect(enExpOk?.attachments?.length).toBe(1);
    expect(enExpOk?.replyText).toContain("Report Export Ready");
  });
});
