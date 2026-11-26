import { withOwnerContext } from "../../../db/client";
import type { ExtractedChatResponse } from "../../../adapters/ai/types";
import { evaluateFinanceMcpGate } from "../../finance/mcp/finance-mcp-gate.guard";
import { executeFinanceMcpTool } from "../../finance";
import { inferRecordAccountCodes } from "../../finance/mcp/mcp-account-inference.helper";
import type { FinanceMcpContext } from "../../finance/mcp/finance-mcp.types";
import type { OutboundChatAttachment } from "../chat.schema";

const EDIT_INTENT_RE = /\b(?:edit|ubah|diubah|revisi|koreksi|perbaiki|ganti|diganti|sesuaikan|penyesuaian|update)\b/i;
const DELETE_INTENT_RE = /\b(?:hapus|batalkan|reverse|void)\b/i;
const PURE_ACK_RE = /^(?:ya\s+sudah\s+benar|sudah\s+benar|terima\s+kasih|makasih|sip|mantap|oke\s+makasih)[.!]*$/i;

export interface ProLegacyBridgeResult {
  disableLegacyBookkeeping: boolean;
  handledByMcp: boolean;
  replyText?: string;
  attachments?: OutboundChatAttachment[];
  blockedByGate?: boolean;
}

/**
 * Mencegah jalur BookkeepingPersister lama mem-bypass Verifikasi 2 Langkah atau mengubah intent "edit"
 * menjadi "tambah transaksi baru" pada Verified Owner Paket Pro.
 */
export async function bridgeOrBlockProLegacyBookkeeping(params: {
  ctx: FinanceMcpContext;
  userMessage: string;
  aiResult: ExtractedChatResponse;
}): Promise<ProLegacyBridgeResult> {
  if (params.ctx.persona !== "assistant") {
    return { disableLegacyBookkeeping: false, handledByMcp: false };
  }

  const gate = await withOwnerContext(params.ctx.ownerId, params.ctx.userId, (tx) =>
    evaluateFinanceMcpGate(tx, params.ctx.ownerId, {
      persona: params.ctx.persona,
      isVerifiedOwner: params.ctx.isVerifiedOwner,
      responseLanguage: params.ctx.responseLanguage,
      userMessage: params.userMessage,
    })
  );

  if (!gate.allowed) {
    return { disableLegacyBookkeeping: false, handledByMcp: false };
  }

  const legacyList = Array.isArray(params.aiResult?.transactions) ? params.aiResult.transactions : [];
  const legacyItem = legacyList[0] || params.aiResult?.transaction;
  if (!legacyItem || !Number(legacyItem.amount) || PURE_ACK_RE.test(params.userMessage.trim())) {
    return { disableLegacyBookkeeping: true, handledByMcp: false };
  }

  const notes = String((legacyItem as any).notes || (legacyItem as any).description || "").trim();
  const amount = Number(legacyItem.amount);

  let synthesizedTool: any;
  if (EDIT_INTENT_RE.test(params.userMessage)) {
    const cleanQuery = notes.replace(/^(?:revisi|edit|ubah)\s*:\s*/i, "").trim();
    synthesizedTool = {
      tool: "finance_update_entry",
      args: {
        targetType: "journal",
        query: cleanQuery || params.userMessage,
        newAmount: amount,
        reason: "Edit via Chat",
      },
    };
  } else if (DELETE_INTENT_RE.test(params.userMessage)) {
    synthesizedTool = {
      tool: "finance_delete_or_reverse",
      args: {
        query: notes || params.userMessage,
        reason: "Pembatalan via Chat",
      },
    };
  } else if (legacyList.length > 1) {
    synthesizedTool = {
      tool: "finance_record_transaction",
      args: {
        description: `Pencatatan ${legacyList.length} Transaksi`,
        items: legacyList.map((item: any) => {
          const isExp = item.type === "expense";
          const desc = String(item.notes || item.description || (isExp ? "Pengeluaran Usaha" : "Pemasukan Usaha")).trim();
          const inferred = inferRecordAccountCodes(
            { description: desc, txType: isExp ? "expense" : "income" },
            params.userMessage
          );
          return {
            entryKind: inferred.entryKind,
            description: desc,
            amount: Number(item.amount),
            txType: isExp ? "expense" : "income",
            debitAccountCode: inferred.rawDebitCode,
            creditAccountCode: inferred.rawCreditCode,
          };
        }),
      },
    };
  } else {
    const isExp = legacyItem.type === "expense";
    const desc = notes || (isExp ? "Pengeluaran Usaha" : "Pemasukan Usaha");
    const inferred = inferRecordAccountCodes(
      { description: desc, txType: isExp ? "expense" : "income" },
      params.userMessage
    );
    synthesizedTool = {
      tool: "finance_record_transaction",
      args: {
        entryKind: inferred.entryKind,
        description: desc,
        amount,
        txType: isExp ? "expense" : "income",
        debitAccountCode: inferred.rawDebitCode,
        creditAccountCode: inferred.rawCreditCode,
      },
    };
  }

  const outcome = await executeFinanceMcpTool(params.ctx, synthesizedTool);
  return {
    disableLegacyBookkeeping: true,
    handledByMcp: outcome.handled,
    replyText: outcome.handled ? outcome.replyText : undefined,
    attachments: outcome.attachments,
    blockedByGate: Boolean(outcome.blockedReason),
  };
}
