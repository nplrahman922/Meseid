import { Elysia, t } from "elysia";
import { enforceProSubscriptionGuard } from "../../middleware/require-pro-owner";
import { listAccountsController } from "./controllers/list-accounts.controller";
import { searchJournalsController } from "./controllers/search-journals.controller";
import { postJournalController } from "./controllers/post-journal.controller";
import { updateJournalController } from "./controllers/update-journal.controller";
import { deleteJournalController } from "./controllers/delete-journal.controller";
import { verifyEvidenceController } from "./controllers/verify-evidence.controller";
import { listSubledgerController } from "./controllers/list-subledger.controller";
import { settleSubledgerController } from "./controllers/settle-subledger.controller";
import { listAssetsController } from "./controllers/list-assets.controller";
import { upsertAssetController } from "./controllers/upsert-asset.controller";
import { getFinanceReportsController } from "./controllers/get-finance-reports.controller";
import { getTaxSummaryController } from "./controllers/get-tax-summary.controller";
import { updateTaxNtpnController } from "./controllers/update-tax-ntpn.controller";

const journalLineSchema = t.Object({
  accountId: t.Optional(t.String()),
  accountCode: t.Optional(t.String()),
  debit: t.Number({ minimum: 0 }),
  credit: t.Number({ minimum: 0 }),
  memo: t.Optional(t.String()),
  partyId: t.Optional(t.String()),
  partyName: t.Optional(t.String()),
  partyType: t.Optional(t.Union([t.Literal("customer"), t.Literal("supplier")])),
  dueDate: t.Optional(t.String()),
});

const channelSchema = t.Optional(
  t.Union([t.Literal("whatsapp"), t.Literal("telegram"), t.Literal("dashboard")])
);

export const keuanganRoutes = new Elysia({ prefix: "/keuangan" })
  .onBeforeHandle(async (ctx: any) => {
    return enforceProSubscriptionGuard(ctx);
  })
  .get("/accounts", listAccountsController as any, {
    query: t.Optional(
      t.Object({
        type: t.Optional(t.String()),
        isCash: t.Optional(t.String()),
        activeOnly: t.Optional(t.String()),
        q: t.Optional(t.String()),
      })
    ),
  })
  .get("/journals", searchJournalsController as any, {
    query: t.Optional(
      t.Object({
        q: t.Optional(t.String()),
        from: t.Optional(t.String()),
        to: t.Optional(t.String()),
        kind: t.Optional(t.Union([t.Literal("normal"), t.Literal("reversal")])),
        accountCode: t.Optional(t.String()),
        limit: t.Optional(t.String()),
        offset: t.Optional(t.String()),
      })
    ),
  })
  .post("/journals", postJournalController as any, {
    body: t.Object({
      txDate: t.Optional(t.String()),
      description: t.String({ minLength: 1 }),
      source: t.Optional(t.Union([t.Literal("text"), t.Literal("ocr"), t.Literal("manual")])),
      sourceRef: t.Optional(t.Union([t.String(), t.Null()])),
      channel: channelSchema,
      lines: t.Array(journalLineSchema, { minItems: 2 }),
      evidence: t.Optional(
        t.Object({
          documentId: t.Optional(t.Union([t.String(), t.Null()])),
          evidenceType: t.Union([
            t.Literal("receipt_photo"),
            t.Literal("transfer_slip"),
            t.Literal("invoice_pdf"),
            t.Literal("manual_note"),
          ]),
          channel: channelSchema,
          merchantName: t.Optional(t.Union([t.String(), t.Null()])),
          receiptNo: t.Optional(t.Union([t.String(), t.Null()])),
          receiptDate: t.Optional(t.Union([t.String(), t.Null()])),
          receiptAmount: t.Optional(t.Union([t.Number({ minimum: 0 }), t.Null()])),
          ocrConfidence: t.Optional(t.Union([t.Number({ minimum: 0, maximum: 100 }), t.Null()])),
          verificationStatus: t.Optional(
            t.Union([
              t.Literal("matched"),
              t.Literal("mismatch"),
              t.Literal("missing_receipt"),
              t.Literal("verified_by_owner"),
            ])
          ),
          notes: t.Optional(t.Union([t.String(), t.Null()])),
        })
      ),
    }),
  })
  .put("/journals/:id", updateJournalController as any, {
    body: t.Object({
      txDate: t.Optional(t.String()),
      description: t.Optional(t.String()),
      reason: t.Optional(t.String()),
      source: t.Optional(t.Union([t.Literal("text"), t.Literal("ocr"), t.Literal("manual")])),
      channel: channelSchema,
      lines: t.Array(journalLineSchema, { minItems: 2 }),
    }),
  })
  .delete("/journals/:id", deleteJournalController as any, {
    query: t.Optional(
      t.Object({
        reason: t.Optional(t.String()),
      })
    ),
  })
  .patch("/evidences/:id/verify", verifyEvidenceController as any, {
    body: t.Object({
      verificationStatus: t.Union([
        t.Literal("matched"),
        t.Literal("mismatch"),
        t.Literal("missing_receipt"),
        t.Literal("verified_by_owner"),
      ]),
      receiptAmount: t.Optional(t.Union([t.Number({ minimum: 0 }), t.Null()])),
      merchantName: t.Optional(t.Union([t.String(), t.Null()])),
      receiptNo: t.Optional(t.Union([t.String(), t.Null()])),
      receiptDate: t.Optional(t.Union([t.String(), t.Null()])),
      notes: t.Optional(t.Union([t.String(), t.Null()])),
    }),
  })
  .get("/subledger", listSubledgerController as any, {
    query: t.Optional(
      t.Object({
        partyType: t.Optional(t.Union([t.Literal("customer"), t.Literal("supplier")])),
        status: t.Optional(t.String()),
        q: t.Optional(t.String()),
      })
    ),
  })
  .post("/subledger/settle", settleSubledgerController as any, {
    body: t.Object({
      subledgerId: t.String({ minLength: 1 }),
      amount: t.Optional(t.Number({ exclusiveMinimum: 0 })),
      dueDate: t.Optional(t.Union([t.String(), t.Null()])),
      cashAccountId: t.Optional(t.String()),
      cashAccountCode: t.Optional(t.String()),
      txDate: t.Optional(t.String()),
      channel: channelSchema,
      notes: t.Optional(t.String()),
    }),
  })
  .get("/assets", listAssetsController as any, {
    query: t.Optional(
      t.Object({
        asOf: t.Optional(t.String()),
        status: t.Optional(t.Union([t.Literal("active"), t.Literal("sold"), t.Literal("disposed")])),
        q: t.Optional(t.String()),
      })
    ),
  })
  .post("/assets", upsertAssetController as any, {
    body: t.Object({
      assetId: t.Optional(t.String()),
      assetCode: t.Optional(t.String()),
      assetName: t.Optional(t.String()),
      category: t.Optional(t.String()),
      accountId: t.Optional(t.String()),
      accountCode: t.Optional(t.String()),
      acquisitionDate: t.Optional(t.String()),
      acquisitionCost: t.Optional(t.Number({ exclusiveMinimum: 0 })),
      residualValue: t.Optional(t.Number({ minimum: 0 })),
      usefulLifeMonths: t.Optional(t.Integer({ minimum: 1 })),
      depreciationMethod: t.Optional(t.Union([t.Literal("straight_line"), t.Literal("none")])),
      status: t.Optional(t.Union([t.Literal("active"), t.Literal("sold"), t.Literal("disposed")])),
      disposalDate: t.Optional(t.Union([t.String(), t.Null()])),
      notes: t.Optional(t.Union([t.String(), t.Null()])),
      purchaseJournalId: t.Optional(t.Union([t.String(), t.Null()])),
      createPurchaseJournal: t.Optional(t.Boolean()),
      paymentMode: t.Optional(t.Union([t.Literal("cash"), t.Literal("credit")])),
      creditAccountId: t.Optional(t.String()),
      cashAccountId: t.Optional(t.String()),
      partyId: t.Optional(t.String()),
      dueDate: t.Optional(t.String()),
      channel: channelSchema,
    }),
  })
  .get("/reports", getFinanceReportsController as any, {
    query: t.Optional(
      t.Object({
        from: t.Optional(t.String()),
        to: t.Optional(t.String()),
        type: t.Optional(
          t.Union([
            t.Literal("all"),
            t.Literal("income_statement"),
            t.Literal("balance_sheet"),
            t.Literal("trial_balance"),
            t.Literal("ratios"),
            t.Literal("revenue_breakdown"),
          ])
        ),
      })
    ),
  })
  .get("/tax-summary", getTaxSummaryController as any, {
    query: t.Optional(
      t.Object({
        taxYear: t.Optional(t.String()),
      })
    ),
  })
  .patch("/tax-ntpn", updateTaxNtpnController as any, {
    body: t.Object({
      taxYear: t.Integer({ minimum: 2020, maximum: 2100 }),
      monthNo: t.Integer({ minimum: 1, maximum: 12 }),
      paymentStatus: t.Union([
        t.Literal("unpaid"),
        t.Literal("paid"),
        t.Literal("exempt_under_500m"),
      ]),
      ntpnCode: t.Optional(t.Union([t.String(), t.Null()])),
      paidAmount: t.Optional(t.Union([t.Number({ minimum: 0 }), t.Null()])),
      paidAt: t.Optional(t.Union([t.String(), t.Null()])),
      notes: t.Optional(t.Union([t.String(), t.Null()])),
    }),
  });
