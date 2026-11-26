import type { Tx } from "../../../db/client";
import { searchJournalsAction } from "../actions/search-journals.action";
import { buildDeleteConfirmReply } from "./finance-confirmation-prompt.helper";
import { findActiveJournalCandidates } from "./finance-journal-lookup.helper";
import { replacePendingFinanceAction } from "./finance-pending-store.helper";
import { renderLocalizedFinanceReply } from "./finance-reply-localizer";
import type { FinanceMcpContext, FinanceMcpExecutionResult } from "./finance-mcp.types";

const fmtRp = (n: number) => `Rp ${new Intl.NumberFormat("id-ID").format(Math.round(Number(n || 0)))}`;

function isUuidLike(val: any): val is string {
  return typeof val === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val.trim());
}

/**
 * Menyiapkan konfirmasi dua langkah 12 bahasa (`pending_actions`) untuk `finance_delete_or_reverse`.
 * Selalu wajib konfirmasi Owner (tidak pernah auto-delete walau AI mengisi `confirmed: true`).
 */
export async function stageDeleteOrReverseConfirmation(
  tx: Tx,
  ctx: FinanceMcpContext,
  args: Record<string, any>
): Promise<FinanceMcpExecutionResult> {
  const tool = "finance_delete_or_reverse" as const;

  if (args.resetAll === true) {
    const activeAll = await tx<any[]>`
      SELECT ju.id::text AS id, ju.journal_number, to_char(ju.tx_date, 'YYYY-MM-DD') AS tx_date,
             ju.description,
             COALESCE((SELECT SUM(jb.debit) FROM jurnal_baris jb WHERE jb.journal_id = ju.id), 0)::float8 AS total_amount
      FROM jurnal_umum ju
      WHERE ju.owner_id = ${ctx.ownerId}::uuid
        AND ju.kind = 'normal'
        AND NOT EXISTS (SELECT 1 FROM jurnal_umum rev WHERE rev.reverses_journal_id = ju.id)
        AND NOT EXISTS (
          SELECT 1 FROM buku_pembantu bp
          JOIN jurnal_baris jb ON jb.id = bp.journal_line_id
          WHERE jb.journal_id = ju.id AND bp.settled_amount > 0
        )
      ORDER BY ju.tx_date DESC, ju.created_at DESC
      LIMIT 50;
    `;
    if (activeAll.length === 0) {
      return { handled: true, executedTool: tool, replyText: "Saat ini tidak ada transaksi aktif yang perlu dibatalkan/direset." };
    }
    const reason = String(args.reason || "Reset semua transaksi aktif via Chat");
    const totalSum = activeAll.reduce((acc, r) => acc + Number(r.total_amount || 0), 0);
    const listPreview = activeAll
      .slice(0, 10)
      .map((j: any) => `[${j.journal_number}] ${j.description} (${fmtRp(j.total_amount)})`)
      .join(", ");
    const prompt = await buildDeleteConfirmReply({
      journalNumber: `${activeAll.length} transaksi aktif`,
      txDate: `${activeAll[activeAll.length - 1]!.tx_date} s.d. ${activeAll[0]!.tx_date}`,
      description: activeAll.length > 10 ? `${listPreview}, ...` : listPreview,
      totalAmount: totalSum,
      reason,
      responseLanguage: ctx.responseLanguage,
      userMessage: ctx.userMessage,
    });
    const pid = await replacePendingFinanceAction(tx, {
      ownerId: ctx.ownerId,
      chatId: ctx.chatId,
      senderId: ctx.senderId,
      type: "finance_confirm_reverse_bulk",
      payload: {
        lang: prompt.lang,
        journalIds: activeAll.map((j: any) => j.id),
        journalNumbers: activeAll.map((j: any) => j.journal_number),
        totalAmount: totalSum,
        reason,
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

  let journal: any = null;

  if (isUuidLike(args.journalId)) {
    const [row] = await tx<any[]>`
      SELECT ju.id::text AS id, ju.journal_number, to_char(ju.tx_date, 'YYYY-MM-DD') AS tx_date,
             ju.description, ju.kind,
             COALESCE((SELECT SUM(jb.debit) FROM jurnal_baris jb WHERE jb.journal_id = ju.id), 0)::float8 AS total_amount,
             EXISTS (SELECT 1 FROM jurnal_umum rev WHERE rev.reverses_journal_id = ju.id) AS is_reversed
      FROM jurnal_umum ju
      WHERE ju.id = ${args.journalId.trim()}::uuid AND ju.owner_id = ${ctx.ownerId}::uuid
      LIMIT 1;
    `;
    journal = row || null;
  } else {
    const searchQ = String(args.query || args.journalId || "").trim();
    const active = await findActiveJournalCandidates(tx, ctx.ownerId, searchQ);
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
          operation: "reverse_journal",
          reason: args.reason || "Pembatalan via Chat",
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
    return { handled: true, executedTool: tool, replyText: "Transaksi yang ingin dibatalkan tidak ditemukan." };
  }
  if (journal.kind === "reversal" || journal.is_reversed) {
    return { handled: true, executedTool: tool, replyText: `Transaksi ${journal.journal_number} sudah pernah dibatalkan sebelumnya.` };
  }

  const reason = String(args.reason || "Pembatalan via Chat");
  const prompt = await buildDeleteConfirmReply({
    journalNumber: journal.journal_number,
    txDate: journal.tx_date,
    description: journal.description,
    totalAmount: journal.total_amount,
    reason,
    responseLanguage: ctx.responseLanguage,
    userMessage: ctx.userMessage,
  });

  const pid = await replacePendingFinanceAction(tx, {
    ownerId: ctx.ownerId,
    chatId: ctx.chatId,
    senderId: ctx.senderId,
    type: "finance_confirm_reverse",
    payload: {
      lang: prompt.lang,
      journalId: journal.id,
      journalNumber: journal.journal_number,
      txDate: journal.tx_date,
      description: journal.description,
      totalAmount: journal.total_amount,
      reason,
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
