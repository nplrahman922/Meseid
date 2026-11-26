import type { Tx } from "../../../db/client";
import { postJournalAction } from "../actions/post-journal.action";
import { resolveAndValidateJournalLines } from "../helpers/resolve-journal-lines.helper";
import { fetchAccountLabelsMap } from "./finance-confirmation-prompt.helper";
import { evaluateOcrReceiptGuard } from "./finance-ocr.guard";
import { replacePendingFinanceAction } from "./finance-pending-store.helper";
import { renderLocalizedFinanceReply, resolveFinanceLocalization } from "./finance-reply-localizer";
import { createAssetActionHelper, resolveMcpAccountCode } from "./mcp-account-fallback.helper";
import { inferRecordAccountCodes } from "./mcp-account-inference.helper";
import type { FinanceMcpContext, FinanceMcpExecutionResult } from "./finance-mcp.types";

const fmtRp = (n: number) => `Rp ${new Intl.NumberFormat("id-ID").format(Math.round(Number(n || 0)))}`;

export interface PreparedRecordEntry {
  entryKind: "cash_or_journal" | "credit_subledger" | "asset";
  debitCode: string;
  creditCode: string;
  debitLabel: string;
  creditLabel: string;
  amount: number;
  ocrCheck: ReturnType<typeof evaluateOcrReceiptGuard> | null;
  journalInput: any;
  assetInput: {
    assetName: string;
    acquisitionDate?: string;
    acquisitionCost: number;
    residualValue: number;
    usefulLifeMonths: number;
  } | null;
}

/**
 * Menyiapkan & memvalidasi satu entri jurnal (+ opsional aset tetap) tanpa menulis ke database,
 * dipakai bersama oleh alur tunggal maupun alur batch multi-item (`finance_record_transaction`).
 */
export async function buildPreparedRecordEntry(
  tx: Tx,
  ownerId: string,
  ctx: FinanceMcpContext,
  args: Record<string, any>
): Promise<PreparedRecordEntry> {
  const amount = Number(args.amount ?? args.ocrReceipt?.receiptAmount ?? 0);
  const hasExplicitDebit = Boolean(String(args.debitAccountCode || "").trim());
  const hasExplicitCredit = Boolean(String(args.creditAccountCode || "").trim());
  const inferred = inferRecordAccountCodes(args, ctx.userMessage);
  const entryKind =
    args.entryKind === "asset" || args.entryKind === "credit_subledger" || args.entryKind === "cash_or_journal"
      ? args.entryKind
      : inferred.entryKind;
  const rawDebit = hasExplicitDebit ? String(args.debitAccountCode).trim() : inferred.rawDebitCode;
  const rawCredit = hasExplicitCredit ? String(args.creditAccountCode).trim() : inferred.rawCreditCode;
  const debitCode = await resolveMcpAccountCode(tx, ownerId, rawDebit, "debit");
  const creditCode = await resolveMcpAccountCode(tx, ownerId, rawCredit, "credit");

  const ocrCheck = args.ocrReceipt
    ? evaluateOcrReceiptGuard({
        channel: ctx.channel,
        ocr: { ...args.ocrReceipt, claimedAmount: args.claimedAmount ?? args.amount },
        responseLanguage: ctx.responseLanguage,
        userMessage: ctx.userMessage,
      })
    : null;

  const description = String(args.description || args.assetName || "Transaksi Usaha").trim();
  const journalInput = {
    txDate: args.txDate,
    description,
    source: args.ocrReceipt ? ("ocr" as const) : ("text" as const),
    channel: ctx.channel,
    lines: [
      { accountCode: debitCode, debit: amount, credit: 0, memo: description },
      {
        accountCode: creditCode,
        debit: 0,
        credit: amount,
        memo: description,
        partyName: args.partyName,
        partyType: args.partyType,
        dueDate: args.dueDate,
      },
    ],
    ...(ocrCheck ? { evidence: ocrCheck.evidencePayload } : {}),
  };

  await resolveAndValidateJournalLines(tx, ownerId, journalInput.lines);
  const labelMap = await fetchAccountLabelsMap(tx, ownerId, [debitCode, creditCode]);

  const usefulLifeRaw = Number(args.usefulLifeMonths ?? 48);
  const usefulLifeMonths = Number.isInteger(usefulLifeRaw) && usefulLifeRaw > 0 ? usefulLifeRaw : 48;

  return {
    entryKind,
    debitCode,
    creditCode,
    debitLabel: labelMap.get(debitCode) || debitCode,
    creditLabel: labelMap.get(creditCode) || creditCode,
    amount,
    ocrCheck,
    journalInput,
    assetInput:
      entryKind === "asset"
        ? {
            assetName: String(args.assetName || description),
            acquisitionDate: args.txDate,
            acquisitionCost: amount,
            residualValue: Number(args.residualValue ?? 0),
            usefulLifeMonths,
          }
        : null,
  };
}

/** Menyimpan antrean konfirmasi 2 langkah untuk banyak item sekaligus (`finance_confirm_record_batch`). */
export async function stageBatchRecordConfirmation(
  tx: Tx,
  ctx: FinanceMcpContext,
  rawItems: Record<string, any>[]
): Promise<FinanceMcpExecutionResult> {
  const prepared: PreparedRecordEntry[] = [];
  for (const item of rawItems) {
    prepared.push(await buildPreparedRecordEntry(tx, ctx.ownerId, ctx, item));
  }

  const totalAmount = prepared.reduce((acc, it) => acc + it.amount, 0);
  const plan = resolveFinanceLocalization({
    responseLanguage: ctx.responseLanguage,
    userMessage: ctx.userMessage,
  });
  const isEn = plan.fastLang === "en";

  const lines = prepared.map((p, idx) => {
    const assetNote = p.assetInput
      ? isEn
        ? ` | Useful life: ${p.assetInput.usefulLifeMonths} mos`
        : ` | Masa manfaat: ${p.assetInput.usefulLifeMonths} bln`
      : "";
    return `${idx + 1}. *${p.journalInput.description}* — *${fmtRp(p.amount)}*\n   • Debit: ${p.debitLabel}\n   • ${isEn ? "Credit" : "Kredit"}: ${p.creditLabel}${assetNote}`;
  });

  const baseFooter = await renderLocalizedFinanceReply({
    section: "confirm_record",
    vars: {
      warningBlock: "",
      txDate: "",
      description: "",
      amount: fmtRp(totalAmount),
      kindLabel: "",
      debitLabel: "",
      creditLabel: "",
      extraLines: "",
    },
    responseLanguage: ctx.responseLanguage,
    userMessage: ctx.userMessage,
  });

  const actionTail =
    baseFooter.text.trim().split("\n").pop()?.trim() ||
    "👉 Ketik *Ya* untuk menyimpan atau *Batal* untuk membatalkan.";
  const header = isEn
    ? `🧾 *Confirmation for ${prepared.length} Entries (Total: ${fmtRp(totalAmount)})*`
    : `🧾 *Konfirmasi Pencatatan ${prepared.length} Transaksi/Aset (Total: ${fmtRp(totalAmount)})*`;
  const replyText = `${header}\n\n${lines.join("\n\n")}\n\n${actionTail}`;

  const pendingId = await replacePendingFinanceAction(tx, {
    ownerId: ctx.ownerId,
    chatId: ctx.chatId,
    senderId: ctx.senderId,
    type: "finance_confirm_record_batch",
    payload: {
      lang: plan.fastLang,
      items: prepared.map((p) => ({
        entryKind: p.entryKind,
        journalInput: p.journalInput,
        assetInput: p.assetInput,
      })),
    },
  });

  return {
    handled: true,
    requiresConfirmation: true,
    pendingActionId: pendingId,
    executedTool: "finance_record_transaction",
    replyText,
  };
}

/** Mengeksekusi seluruh entri batch setelah Owner membalas konfirmasi `Ya`. */
export async function executeBatchRecordPending(
  tx: Tx,
  ownerId: string,
  pendingId: string,
  payload: any
): Promise<{ replyText: string; results: any[] }> {
  const items = Array.isArray(payload.items) ? payload.items : [];
  const results: any[] = [];
  for (const item of items) {
    const posted = await postJournalAction(tx, ownerId, item.journalInput);
    if (item.entryKind === "asset" && item.assetInput) {
      await createAssetActionHelper(tx, ownerId, item.assetInput, posted.id, posted.total_amount);
    }
    results.push(posted);
  }
  await tx`UPDATE pending_actions SET status = 'confirmed', updated_at = now() WHERE id = ${pendingId}::uuid;`;

  const totalAmount = results.reduce((sum, r) => sum + Number(r.total_amount || 0), 0);
  const summaryLines = results
    .map((r, i) => `${i + 1}. **${r.description}** — ${fmtRp(r.total_amount)} (${r.journal_number})`)
    .join("\n");

  const replyText =
    `✅ *${results.length} Transaksi/Aset Berhasil Dicatat!* (Total: *${fmtRp(totalAmount)}*)\n\n` +
    summaryLines;

  return { replyText, results };
}
