import type { Tx } from "../../../db/client";
import { listAssetsAction } from "../actions/list-assets.action";
import { listSubledgerAction } from "../actions/list-subledger.action";
import { searchJournalsAction } from "../actions/search-journals.action";
import { buildUpdateConfirmReply } from "./finance-confirmation-prompt.helper";
import { findActiveJournalCandidates } from "./finance-journal-lookup.helper";
import { replacePendingFinanceAction } from "./finance-pending-store.helper";
import { renderLocalizedFinanceReply } from "./finance-reply-localizer";
import { resolveMcpAccountCode } from "./mcp-account-fallback.helper";
import type { FinanceMcpContext, FinanceMcpExecutionResult } from "./finance-mcp.types";

const fmtRp = (n: number) => `Rp ${new Intl.NumberFormat("id-ID").format(Math.round(Number(n || 0)))}`;

function isUuidLike(val: any): val is string {
  return typeof val === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val.trim());
}

/**
 * Menyiapkan konfirmasi dua langkah 12 bahasa (`pending_actions`) untuk `finance_update_entry`.
 */
export async function stageUpdateEntryConfirmation(
  tx: Tx,
  ctx: FinanceMcpContext,
  args: Record<string, any>
): Promise<FinanceMcpExecutionResult> {
  const tool = "finance_update_entry" as const;

  if (args.targetType === "subledger") {
    if (!args.dueDate) {
      return { handled: true, executedTool: tool, replyText: "Tanggal jatuh tempo baru wajib diisi." };
    }
    let item: any = null;
    const allSubs = await listSubledgerAction(tx, ctx.ownerId, {
      q: isUuidLike(args.targetId) ? undefined : String(args.query || args.targetId || ""),
    });
    if (isUuidLike(args.targetId)) {
      item = allSubs.items.find((s: any) => s.subledger_id === args.targetId.trim()) || null;
    } else if (allSubs.items.length > 1) {
      const listLines = allSubs.items.map(
        (s: any, i: number) => `${i + 1}. [${s.journal_number}] ${s.tx_date} — ${s.party_name} (${fmtRp(s.outstanding_amount)})`
      );
      const rendered = await renderLocalizedFinanceReply({
        section: "disambiguation_list",
        vars: { count: String(allSubs.items.length), listLines: listLines.join("\n") },
        responseLanguage: ctx.responseLanguage,
        userMessage: ctx.userMessage,
      });
      const pid = await replacePendingFinanceAction(tx, {
        ownerId: ctx.ownerId,
        chatId: ctx.chatId,
        senderId: ctx.senderId,
        type: "finance_disambiguation",
        payload: {
          lang: rendered.lang,
          operation: "update_subledger",
          dueDate: args.dueDate,
          channel: ctx.channel,
          options: allSubs.items.map((s: any, idx: number) => ({
            number: idx + 1,
            entityId: s.subledger_id,
            refCode: s.journal_number,
            txDate: s.tx_date,
            label: `${s.party_name} — ${s.description}`,
            oldDueDate: s.due_date,
            amount: s.outstanding_amount,
          })),
        },
      });
      return {
        handled: true,
        requiresDisambiguation: true,
        pendingActionId: pid,
        executedTool: tool,
        replyText: rendered.text,
      };
    } else {
      item = allSubs.items[0] || null;
    }

    if (!item) {
      return { handled: true, executedTool: tool, replyText: "Data utang/piutang yang ingin diubah tidak ditemukan." };
    }

    const prompt = await buildUpdateConfirmReply({
      detailLines: [
        `• [${item.journal_number}] ${item.party_name} — ${item.description}`,
        `• Due Date: ${item.due_date || "-"} → **${args.dueDate}**`,
      ],
      responseLanguage: ctx.responseLanguage,
      userMessage: ctx.userMessage,
    });
    const pid = await replacePendingFinanceAction(tx, {
      ownerId: ctx.ownerId,
      chatId: ctx.chatId,
      senderId: ctx.senderId,
      type: "finance_confirm_update",
      payload: {
        lang: prompt.lang,
        targetType: "subledger",
        targetId: item.subledger_id,
        dueDate: args.dueDate,
        summaryLabel: `[${item.journal_number}] ${item.party_name}`,
      },
    });
    return {
      handled: true,
      requiresConfirmation: true,
      pendingActionId: pid,
      executedTool: tool,
      replyText: prompt.replyText,
    };
  }

  if (args.targetType === "asset") {
    const res = await listAssetsAction(tx, ctx.ownerId, {
      q: isUuidLike(args.targetId) ? undefined : String(args.query || args.targetId || ""),
    });
    const item = isUuidLike(args.targetId)
      ? res.items.find((a: any) => a.id === args.targetId.trim())
      : res.items[0];
    if (!item) {
      return { handled: true, executedTool: tool, replyText: "Aset tetap yang ingin diubah tidak ditemukan." };
    }
    if (args.residualValue !== undefined && Number(args.residualValue) > Number(item.acquisition_cost)) {
      return { handled: true, executedTool: tool, replyText: "Nilai residu tidak boleh melebihi harga perolehan aset." };
    }

    const lines = [`• [${item.asset_code}] ${item.asset_name}`];
    if (args.assetName) lines.push(`• Name: **${args.assetName}**`);
    if (args.usefulLifeMonths) lines.push(`• Useful Life: **${args.usefulLifeMonths} mo**`);
    if (args.residualValue !== undefined) lines.push(`• Residual: **${fmtRp(args.residualValue)}**`);

    const prompt = await buildUpdateConfirmReply({
      detailLines: lines,
      responseLanguage: ctx.responseLanguage,
      userMessage: ctx.userMessage,
    });
    const pid = await replacePendingFinanceAction(tx, {
      ownerId: ctx.ownerId,
      chatId: ctx.chatId,
      senderId: ctx.senderId,
      type: "finance_confirm_update",
      payload: {
        lang: prompt.lang,
        targetType: "asset",
        targetId: item.id,
        assetName: args.assetName,
        usefulLifeMonths: args.usefulLifeMonths,
        residualValue: args.residualValue,
        summaryLabel: `[${item.asset_code}] ${item.asset_name}`,
      },
    });

    return {
      handled: true,
      requiresConfirmation: true,
      pendingActionId: pid,
      executedTool: tool,
      replyText: prompt.replyText,
    };
  }

  if (args.targetType === "evidence" && isUuidLike(args.targetId)) {
    const [ev] = await tx<any[]>`
      SELECT te.id::text AS id, te.merchant_name, te.receipt_amount::float8 AS receipt_amount, ju.journal_number
      FROM transaction_evidences te
      JOIN jurnal_umum ju ON ju.id = te.journal_id
      WHERE te.id = ${args.targetId.trim()}::uuid AND te.owner_id = ${ctx.ownerId}::uuid
      LIMIT 1;
    `;
    if (!ev) {
      return { handled: true, executedTool: tool, replyText: "Bukti transaksi tidak ditemukan." };
    }
    const prompt = await buildUpdateConfirmReply({
      detailLines: [
        `• [${ev.journal_number}] ${ev.merchant_name || "-"}`,
        `• Amount: ${ev.receipt_amount !== null ? fmtRp(ev.receipt_amount) : "-"}`,
      ],
      responseLanguage: ctx.responseLanguage,
      userMessage: ctx.userMessage,
    });
    const pid = await replacePendingFinanceAction(tx, {
      ownerId: ctx.ownerId,
      chatId: ctx.chatId,
      senderId: ctx.senderId,
      type: "finance_confirm_update",
      payload: { lang: prompt.lang, targetType: "evidence", targetId: ev.id, summaryLabel: ev.journal_number },
    });
    return {
      handled: true,
      requiresConfirmation: true,
      pendingActionId: pid,
      executedTool: tool,
      replyText: prompt.replyText,
    };
  }

  let journal: any = null;
  if (isUuidLike(args.targetId)) {
    const [row] = await tx<any[]>`
      SELECT ju.id::text AS id, ju.journal_number, to_char(ju.tx_date, 'YYYY-MM-DD') AS tx_date,
             ju.description, ju.kind,
             COALESCE((SELECT SUM(jb.debit) FROM jurnal_baris jb WHERE jb.journal_id = ju.id), 0)::float8 AS total_amount,
             EXISTS (SELECT 1 FROM jurnal_umum rev WHERE rev.reverses_journal_id = ju.id) AS is_reversed
      FROM jurnal_umum ju
      WHERE ju.id = ${args.targetId.trim()}::uuid AND ju.owner_id = ${ctx.ownerId}::uuid
      LIMIT 1;
    `;
    journal = row || null;
  } else {
    const active = await findActiveJournalCandidates(tx, ctx.ownerId, String(args.query || args.targetId || ""));
    if (active.length > 1) {
      const listLines = active.map((j: any, i: number) => `${i + 1}. [${j.journal_number}] ${j.tx_date} — ${j.description} (${fmtRp(j.total_amount)})`);
      const rendered = await renderLocalizedFinanceReply({
        section: "disambiguation_list",
        vars: { count: String(active.length), listLines: listLines.join("\n") },
        responseLanguage: ctx.responseLanguage,
        userMessage: ctx.userMessage,
      });
      const pid = await replacePendingFinanceAction(tx, {
        ownerId: ctx.ownerId,
        chatId: ctx.chatId,
        senderId: ctx.senderId,
        type: "finance_disambiguation",
        payload: {
          lang: rendered.lang,
          operation: "update_journal",
          newAmount: args.newAmount,
          debitAccountCode: args.debitAccountCode,
          creditAccountCode: args.creditAccountCode,
          description: args.description,
          txDate: args.txDate,
          reason: args.reason || "Koreksi via Asisten Chat",
          channel: ctx.channel,
          options: active.map((j: any, idx: number) => ({
            number: idx + 1,
            entityId: j.id,
            refCode: j.journal_number,
            txDate: j.tx_date,
            label: j.description,
            amount: j.total_amount,
          })),
        },
      });
      return {
        handled: true,
        requiresDisambiguation: true,
        pendingActionId: pid,
        executedTool: tool,
        replyText: rendered.text,
      };
    }
    journal = active[0] || null;
  }

  if (!journal) {
    return { handled: true, executedTool: tool, replyText: "Jurnal transaksi yang ingin diubah tidak ditemukan." };
  }
  if (journal.kind === "reversal" || journal.is_reversed) {
    return { handled: true, executedTool: tool, replyText: `Transaksi ${journal.journal_number} sudah pernah dibatalkan/dibalik sebelumnya.` };
  }

  const origLines = await tx<{ account_id: string; debit: number; credit: number }[]>`
    SELECT account_id::text AS account_id, debit::float8, credit::float8
    FROM jurnal_baris
    WHERE journal_id = ${journal.id}::uuid
    ORDER BY debit DESC;
  `;
  if (origLines.length < 2) {
    return { handled: true, executedTool: tool, replyText: "Struktur baris jurnal tidak lengkap untuk diedit." };
  }

  const nextAmount = Number(args.newAmount ?? journal.total_amount);
  if (!Number.isFinite(nextAmount) || nextAmount <= 0) {
    return { handled: true, executedTool: tool, replyText: "Nominal transaksi baru harus lebih besar dari 0." };
  }

  const resolvedDebitCode = args.debitAccountCode
    ? await resolveMcpAccountCode(tx, ctx.ownerId, String(args.debitAccountCode), "debit")
    : undefined;
  const resolvedCreditCode = args.creditAccountCode
    ? await resolveMcpAccountCode(tx, ctx.ownerId, String(args.creditAccountCode), "credit")
    : undefined;

  const linesPayload = [
    resolvedDebitCode
      ? { accountCode: resolvedDebitCode, debit: nextAmount, credit: 0 }
      : { accountId: origLines[0].account_id, debit: nextAmount, credit: 0 },
    resolvedCreditCode
      ? { accountCode: resolvedCreditCode, debit: 0, credit: nextAmount }
      : { accountId: origLines[origLines.length - 1].account_id, debit: 0, credit: nextAmount },
  ];

  const reason = String(args.reason || "Koreksi via Asisten Chat");
  const prompt = await buildUpdateConfirmReply({
    detailLines: [
      `• [${journal.journal_number}] (${journal.tx_date}) — ${args.description || journal.description}`,
      `• ${fmtRp(journal.total_amount)} → **${fmtRp(nextAmount)}** (${reason})`,
    ],
    responseLanguage: ctx.responseLanguage,
    userMessage: ctx.userMessage,
  });
  const pid = await replacePendingFinanceAction(tx, {
    ownerId: ctx.ownerId,
    chatId: ctx.chatId,
    senderId: ctx.senderId,
    type: "finance_confirm_update",
    payload: {
      lang: prompt.lang,
      targetType: "journal",
      targetId: journal.id,
      journalNumber: journal.journal_number,
      updateInput: {
        txDate: args.txDate || journal.tx_date,
        description: args.description || journal.description,
        reason,
        channel: ctx.channel,
        lines: linesPayload,
      },
    },
  });

  return {
    handled: true,
    requiresConfirmation: true,
    pendingActionId: pid,
    executedTool: tool,
    replyText: prompt.replyText,
  };
}
