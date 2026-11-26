import { withOwnerContext } from "../../../db/client";
import { executeDocMcpTool } from "../../documents/mcp/doc-mcp.executor";
import { listAssetsAction } from "../actions/list-assets.action";
import { listSubledgerAction } from "../actions/list-subledger.action";
import { searchJournalsAction } from "../actions/search-journals.action";
import {
  buildRecordConfirmReply,
  buildSettleConfirmReply,
} from "./finance-confirmation-prompt.helper";
import {
  stageExportReportConfirmation,
  stageTaxNtpnConfirmation,
} from "./finance-export-doc-stager.helper";
import { evaluateFinanceMcpGate } from "./finance-mcp-gate.guard";
import { validateFinanceMcpCall } from "./finance-mcp.validator";
import { stageDeleteOrReverseConfirmation } from "./finance-delete-stager.helper";
import { processFinancePendingReply } from "./finance-pending-action.handler";
import { replacePendingFinanceAction } from "./finance-pending-store.helper";
import {
  buildPreparedRecordEntry,
  stageBatchRecordConfirmation,
} from "./finance-record-batch.helper";
import { renderLocalizedFinanceReply } from "./finance-reply-localizer";
import { formatDetailedFinanceReportReply } from "./finance-report-formatter.helper";
import { mergeQueryReportBatchCalls } from "./finance-report-sections.helper";
import { stageUpdateEntryConfirmation } from "./finance-update-stager.helper";
import { getTaxSummaryAction } from "../actions/get-tax-summary.action";
import type { FinanceMcpContext, FinanceMcpExecutionResult } from "./finance-mcp.types";

const fmtRp = (n: number) => `Rp ${new Intl.NumberFormat("id-ID").format(Math.round(Number(n || 0)))}`;

function normalizeBatchInvocation(rawInvocation: any): any {
  if (!Array.isArray(rawInvocation)) return rawInvocation;
  const calls = rawInvocation.map((c) => validateFinanceMcpCall(c));
  const validCalls = calls.filter((r): r is { ok: true; call: any } => r.ok).map((r) => r.call);
  if (validCalls.length === 0) return rawInvocation[0];
  if (validCalls.length === 1) return { tool: validCalls[0].tool, args: validCalls[0].args };

  const recordItems: Record<string, any>[] = [];
  for (const call of validCalls) {
    if (call.tool === "finance_record_transaction") {
      if (Array.isArray(call.args.items) && call.args.items.length > 0) {
        recordItems.push(...call.args.items);
      } else {
        recordItems.push(call.args);
      }
    }
  }
  if (recordItems.length > 0) {
    return {
      tool: "finance_record_transaction",
      args: { description: `Pencatatan ${recordItems.length} Transaksi/Aset`, items: recordItems },
    };
  }
  const mergedQuery = mergeQueryReportBatchCalls(validCalls);
  if (mergedQuery) {
    return mergedQuery;
  }
  return { tool: validCalls[0].tool, args: validCalls[0].args };
}

/**
 * Dispatcher tunggal Tool MCP Pembukuan (`finance_*`) & Dokumen (`doc_*`)
 * lintas model Pro & Free-Tier JSON Fallback dengan Verifikasi 2 Langkah (`pending_actions`).
 */
export async function executeFinanceMcpTool(
  ctx: FinanceMcpContext,
  rawInvocation: any
): Promise<FinanceMcpExecutionResult> {
  const normalizedRaw = normalizeBatchInvocation(rawInvocation);
  const validated = validateFinanceMcpCall(normalizedRaw);
  if (!validated.ok) {
    return {
      handled: false,
      blockedReason: "INVALID_CONTRACT",
      replyText: validated.error,
    };
  }

  const gateResult = await withOwnerContext(ctx.ownerId, ctx.userId, async (tx) =>
    evaluateFinanceMcpGate(tx, ctx.ownerId, {
      persona: ctx.persona,
      isVerifiedOwner: ctx.isVerifiedOwner,
      responseLanguage: ctx.responseLanguage,
    })
  );
  if (!gateResult.allowed) {
    return {
      handled: true,
      blockedReason: gateResult.reason,
      replyText: gateResult.denialMessage || "Akses MCP pembukuan ditolak.",
    };
  }

  if (
    validated.call.tool === "doc_list_or_read" ||
    validated.call.tool === "doc_create_from_template" ||
    validated.call.tool === "doc_patch_or_revert"
  ) {
    return executeDocMcpTool(ctx, validated.call.tool, validated.call.args);
  }

  return withOwnerContext(ctx.ownerId, ctx.userId, async (tx) => {
    const { tool, args } = validated.call;

    if (tool === "finance_confirm_pending") {
      const pendingRes = await processFinancePendingReply(
        ctx,
        args.decision === "cancel" ? "Batal" : "Ya",
        { explicitDecision: args.decision }
      );
      if (pendingRes?.handled) return pendingRes;
      return {
        handled: true,
        executedTool: tool,
        replyText: "Saat ini tidak ada draf transaksi yang menunggu konfirmasi.",
      };
    }

    if (tool === "finance_record_transaction") {
      if (args.entryKind === "settle_subledger") {
        const subs = await listSubledgerAction(tx, ctx.ownerId, { q: args.partyName || args.description });
        const openSubs = subs.items.filter((s: any) => s.status !== "paid" && s.status !== "voided");

        const targetSub = args.subledgerId
          ? openSubs.find((s: any) => s.subledger_id === String(args.subledgerId)) ||
            subs.items.find((s: any) => s.subledger_id === String(args.subledgerId))
          : openSubs.length === 1
            ? openSubs[0]
            : null;

        if (!args.subledgerId && openSubs.length > 1) {
          const lines = openSubs.map(
            (s: any, i: number) => `${i + 1}. [${s.journal_number}] ${s.tx_date} — ${s.party_name} (${fmtRp(s.outstanding_amount)}) — Status: ${s.status}`
          );
          const rendered = await renderLocalizedFinanceReply({
            section: "disambiguation_list",
            vars: { count: String(openSubs.length), listLines: lines.join("\n") },
            responseLanguage: ctx.responseLanguage,
            userMessage: ctx.userMessage,
          });
          const pendingId = await replacePendingFinanceAction(tx, {
            ownerId: ctx.ownerId,
            chatId: ctx.chatId,
            senderId: ctx.senderId,
            type: "finance_disambiguation",
            payload: {
              lang: rendered.lang,
              operation: "settle_subledger",
              amount: args.amount ? Number(args.amount) : null,
              channel: ctx.channel,
              options: openSubs.map((s: any, idx: number) => ({
                number: idx + 1,
                entityId: s.subledger_id,
                refCode: s.journal_number,
                txDate: s.tx_date,
                label: `${s.party_name} — ${s.description}`,
                amount: s.outstanding_amount,
                status: s.status,
              })),
            },
          });
          return {
            handled: true,
            requiresDisambiguation: true,
            pendingActionId: pendingId,
            executedTool: tool,
            replyText: rendered.text,
          };
        }

        if (!targetSub) {
          return { handled: true, executedTool: tool, replyText: "Tidak ditemukan utang/piutang aktif yang cocok." };
        }

        const payAmount = Number(args.amount || targetSub.outstanding_amount || 0);
        const prompt = await buildSettleConfirmReply({
          refCode: targetSub.journal_number,
          partyName: targetSub.party_name,
          description: targetSub.description,
          outstandingAmount: targetSub.outstanding_amount,
          payAmount,
          txDate: args.txDate,
          responseLanguage: ctx.responseLanguage,
          userMessage: ctx.userMessage,
        });
        const pendingId = await replacePendingFinanceAction(tx, {
          ownerId: ctx.ownerId,
          chatId: ctx.chatId,
          senderId: ctx.senderId,
          type: "finance_confirm_settle",
          payload: {
            lang: prompt.lang,
            refCode: targetSub.journal_number,
            settleInput: {
              subledgerId: targetSub.subledger_id,
              amount: payAmount,
              txDate: args.txDate,
              channel: ctx.channel,
              notes: args.description,
            },
          },
        });
        return {
          handled: true,
          requiresConfirmation: true,
          pendingActionId: pendingId,
          executedTool: tool,
          replyText: prompt.replyText,
        };
      }

      if (Array.isArray(args.items) && args.items.length > 0) {
        if (args.items.length === 1) {
          Object.assign(args, args.items[0]);
        } else {
          return stageBatchRecordConfirmation(tx, ctx, args.items);
        }
      }

      const prepared = await buildPreparedRecordEntry(tx, ctx.ownerId, ctx, args);
      const prompt = await buildRecordConfirmReply({
        txDate: prepared.journalInput.txDate,
        description: prepared.journalInput.description,
        amount: prepared.amount,
        debitLabel: prepared.debitLabel,
        creditLabel: prepared.creditLabel,
        entryKind: prepared.entryKind,
        partyName: args.partyName,
        dueDate: args.dueDate,
        ocrWarningNote: prepared.ocrCheck?.warningNote || null,
        merchantName: args.ocrReceipt?.merchantName || null,
        responseLanguage: ctx.responseLanguage,
        userMessage: ctx.userMessage,
      });

      const pendingType = prepared.ocrCheck?.hasWarning ? "finance_ocr_confirm" : "finance_confirm_record";
      const pendingId = await replacePendingFinanceAction(tx, {
        ownerId: ctx.ownerId,
        chatId: ctx.chatId,
        senderId: ctx.senderId,
        type: pendingType,
        payload: {
          lang: prompt.lang,
          entryKind: prepared.entryKind,
          reason: prepared.ocrCheck?.reason || null,
          journalInput: prepared.journalInput,
          assetInput: prepared.assetInput,
        },
      });

      return {
        handled: true,
        requiresConfirmation: true,
        pendingActionId: pendingId,
        executedTool: tool,
        replyText: prompt.replyText,
      };
    }

    if (tool === "finance_search_entries") {
      const targetType = args.targetType || "journal";
      if (targetType === "subledger") {
        const res = await listSubledgerAction(tx, ctx.ownerId, { q: args.q, status: args.status });
        return {
          handled: true,
          executedTool: tool,
          resultData: res,
          replyText: res.disambiguation.promptText || (res.items.length === 1 ? `[${res.items[0].journal_number}] ${res.items[0].party_name} (${fmtRp(res.items[0].outstanding_amount)}) — Status: ${res.items[0].status}` : "Tidak ditemukan data utang/piutang."),
        };
      }
      if (targetType === "asset") {
        const res = await listAssetsAction(tx, ctx.ownerId, { q: args.q });
        return {
          handled: true,
          executedTool: tool,
          resultData: res,
          replyText: res.disambiguation.promptText || (res.items.length === 1 ? `[${res.items[0].asset_code}] ${res.items[0].asset_name} — Nilai Buku ${fmtRp(res.items[0].book_value)}` : "Tidak ditemukan aset tetap."),
        };
      }
      const res = await searchJournalsAction(tx, ctx.ownerId, { q: args.q, from: args.from, to: args.to });
      return {
        handled: true,
        executedTool: tool,
        resultData: res,
        replyText: res.disambiguation.promptText || (res.items.length === 1 ? `[${res.items[0].journal_number}] ${res.items[0].tx_date} — ${res.items[0].description} (${fmtRp(res.items[0].total_amount)}) — Status: ${res.items[0].effective_status}` : "Tidak ditemukan jurnal transaksi yang cocok."),
      };
    }

    if (tool === "finance_update_entry") {
      return stageUpdateEntryConfirmation(tx, ctx, args);
    }

    if (tool === "finance_delete_or_reverse") {
      return stageDeleteOrReverseConfirmation(tx, ctx, args);
    }

    if (tool === "finance_query_report") {
      if (args.reportType === "spt_annual") {
        const spt = await getTaxSummaryAction(tx, ctx.ownerId, Number(args.taxYear || new Date().getFullYear()));
        return {
          handled: true,
          executedTool: tool,
          resultData: spt,
          replyText: `Ringkasan SPT ${spt.taxYear}: Omzet Bruto ${fmtRp(spt.totals.totalGrossRevenue)}, Estimasi PPh Final 0,5% = ${fmtRp(spt.totals.totalEstimatedPph)}.`,
        };
      }
      const detailed = await formatDetailedFinanceReportReply(tx, ctx.ownerId, {
        reportType: args.reportType,
        sections: args.sections,
        from: args.from,
        to: args.to,
      });
      return {
        handled: true,
        executedTool: tool,
        resultData: detailed.reportData,
        replyText: detailed.replyText,
      };
    }

    if (tool === "finance_update_tax_ntpn") {
      return stageTaxNtpnConfirmation(tx, ctx, args);
    }

    // finance_export_period_report -> 2-step confirmation (12 bahasa)
    return stageExportReportConfirmation(tx, ctx, args);
  });
}
