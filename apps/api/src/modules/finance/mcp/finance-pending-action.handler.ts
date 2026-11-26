import { appSql, withOwnerContext, type Tx } from "../../../db/client";
import type { SupportedBookingLang } from "../../chat/pipeline/booking-language.registry";
import { deleteJournalAction } from "../actions/delete-journal.action";
import { postJournalAction } from "../actions/post-journal.action";
import { settleSubledgerAction } from "../actions/settle-subledger.action";
import { updateAssetAttributesAction } from "../actions/update-asset-attributes.action";
import { updateJournalAction } from "../actions/update-journal.action";
import { updateSubledgerDueDateAction } from "../actions/update-subledger-due-date.action";
import { verifyEvidenceAction } from "../actions/verify-evidence.action";
import {
  buildDeleteConfirmReply,
  buildUpdateConfirmReply,
} from "./finance-confirmation-prompt.helper";
import { evaluateFinanceMcpGate } from "./finance-mcp-gate.guard";
import {
  ALL_FINANCE_PENDING_TYPES,
  isLatestPendingFinanceInChat,
  replacePendingFinanceAction,
} from "./finance-pending-store.helper";
import { renderLocalizedFinanceReply } from "./finance-reply-localizer";
import { executeBatchRecordPending } from "./finance-record-batch.helper";
import { executePendingExportDocOrTax } from "./finance-export-doc-stager.helper";
import { createAssetActionHelper } from "./mcp-account-fallback.helper";
import type { FinanceMcpContext, FinanceMcpExecutionResult } from "./finance-mcp.types";

const fmtRp = (n: number) => `Rp ${new Intl.NumberFormat("id-ID").format(Math.round(Number(n || 0)))}`;

// Kata kunci konfirmasi & batal lintas 12 bahasa + frasa lisan alami VN (e.g. "Iya boleh-boleh", "Ya silakan")
const CONFIRM_RE =
  /^(?:ya|yes|yeah|yep|yup|iya|oke|ok|okay|setuju|simpan|konfirmasi|confirm|confirmed|save|proceed|agree|lanjut|betul|benar|boleh|gas|silakan|silahkan|y|sí|si|vale|confirmar|confirmo|aceptar|oui|d'accord|confirmer|enregistrer|valider|ja|bestätigen|bestaetigen|speichern|einverstanden|weiter|sim|salvar|concordo|да|хорошо|подтверждаю|подтвердить|сохранить|согласен|はい|了解|確認|保存|同意|うん|ええ|好|好的|是|是的|确认|確定|保存|继续|繼續|可以|네|예|확인|저장|동의|좋아요|نعم|موافق|تأكيد|اكيد|أكيد|حفظ|استمر|حسنا|حسناً|طيب|ايوه|أيوه|हाँ|हां|जी|ठीक\s*है|पुष्टि|सहेजें|आगे\s*बढ़ें|सही)(?:[\s,-]+(?:boleh|ya|iya|bos|min|simpan|catat|hapus|ubah|lanjut|setuju|aja|dong|deh|siap|banget|silakan))*[.!！。؟]*$/i;

const CANCEL_RE =
  /^(?:batal|cancel|tidak|no|nope|gak|nggak|engga|enggak|jangan|urungkan|skip|abort|decline|n|cancelar|anular|annuler|non|abbrechen|nein|stornieren|não|nao|отмена|отменить|нет|не\s*надо|いいえ|キャンセル|やめ|やめる|中止|不要|取消|不|不是|算了|아니요|아니오|취소|그만|중단|إلغاء|الغاء|لا|لأ|تراجع|غير\s*موافق|नहीं|रद्द|रद्द\s*करें|मत|छोड़ो)(?:[\s,-]+(?:bos|min|aja|dong|deh|dulu|ya))*[.!！。؟]*$/i;

export function isShortFinanceDecisionMessage(msg: string): boolean {
  const clean = (msg || "").trim();
  if (!clean) return false;
  return (
    CONFIRM_RE.test(clean) ||
    CANCEL_RE.test(clean) ||
    /^(?:nomor|no\.?|pilihan|pilih|option|number|#)?\s*\d+$/i.test(clean)
  );
}

export async function findActiveFinancePendingAction(
  tx: Tx,
  ownerId: string,
  chatId: string
) {
  const [row] = await tx<any[]>`
    SELECT id::text AS id, type, payload
    FROM pending_actions
    WHERE owner_id = ${ownerId}::uuid
      AND status = 'pending'
      AND expires_at > now()
      AND type = ANY(${appSql.array([...ALL_FINANCE_PENDING_TYPES])}::text[])
      AND payload->>'chatId' = ${chatId}
    ORDER BY created_at DESC
    LIMIT 1;
  `;
  return row || null;
}

function extractSelectionIndex(msg: string, maxOptions: number): number | null {
  const trimmed = msg.trim();
  const numMatch =
    trimmed.match(/^(?:nomor|no\.?|pilihan|pilih|option|number|#)?\s*(\d+)$/i) ||
    trimmed.match(/\b(?:nomor|no\.?)\s*(\d+)\b/i);
  if (!numMatch) return null;
  const idx = Number(numMatch[1]);
  return Number.isInteger(idx) && idx >= 1 && idx <= maxOptions ? idx : null;
}

/**
 * Memproses balasan konfirmasi ("Ya"/"Batal"/12 bahasa) atau pemilihan nomor disambiguasi
 * dari `pending_actions` untuk semua mutasi keuangan.
 */
export async function processFinancePendingReply(
  ctx: FinanceMcpContext,
  userMessage: string,
  options?: { requireLatestInChat?: boolean; explicitDecision?: "confirm" | "cancel" }
): Promise<FinanceMcpExecutionResult | null> {
  const cleanMsg = (userMessage || "").trim();
  if (!cleanMsg && !options?.explicitDecision) return null;

  const isCancel = options?.explicitDecision === "cancel" || CANCEL_RE.test(cleanMsg);
  const isConfirm = options?.explicitDecision === "confirm" || (!isCancel && CONFIRM_RE.test(cleanMsg));

  return withOwnerContext(ctx.ownerId, ctx.userId, async (tx) => {
    if (options?.requireLatestInChat) {
      const isFinanceLatest = await isLatestPendingFinanceInChat(tx, ctx.ownerId, ctx.chatId);
      if (!isFinanceLatest) return null;
    }

    const pending = await findActiveFinancePendingAction(tx, ctx.ownerId, ctx.chatId);
    if (!pending) return null;

    const payload = typeof pending.payload === "string" ? JSON.parse(pending.payload) : pending.payload;
    const savedLang = payload.lang as SupportedBookingLang | undefined;

    const gate = await evaluateFinanceMcpGate(tx, ctx.ownerId, {
      persona: ctx.persona,
      isVerifiedOwner: ctx.isVerifiedOwner,
      responseLanguage: ctx.responseLanguage,
      userMessage: ctx.userMessage || cleanMsg,
    });
    if (!gate.allowed) {
      return {
        handled: true,
        blockedReason: gate.reason,
        replyText: gate.denialMessage || "Akses pembukuan ditolak.",
      };
    }

    if (isCancel) {
      await tx`UPDATE pending_actions SET status = 'cancelled', updated_at = now() WHERE id = ${pending.id}::uuid;`;
      const rendered = await renderLocalizedFinanceReply({
        section: "pending_cancelled",
        responseLanguage: ctx.responseLanguage,
        fallbackLang: savedLang || "id",
      });
      return { handled: true, replyText: rendered.text };
    }

    if (isConfirm) {
      const extRes = await executePendingExportDocOrTax(tx, ctx, pending.id, pending.type, payload, savedLang);
      if (extRes) return extRes;
    }

    if ((pending.type === "finance_confirm_record" || pending.type === "finance_ocr_confirm") && isConfirm) {
      const journalInput = { ...payload.journalInput };
      if (pending.type === "finance_ocr_confirm" && journalInput.evidence) {
        journalInput.evidence = { ...journalInput.evidence, verificationStatus: "verified_by_owner" };
      }
      const posted = await postJournalAction(tx, ctx.ownerId, journalInput);
      if (payload.entryKind === "asset" && payload.assetInput) {
        await createAssetActionHelper(tx, ctx.ownerId, payload.assetInput, posted.id, posted.total_amount);
      }
      await tx`UPDATE pending_actions SET status = 'confirmed', updated_at = now() WHERE id = ${pending.id}::uuid;`;
      const rendered = await renderLocalizedFinanceReply({
        section: "pending_record_success",
        vars: {
          description: posted.description,
          amount: fmtRp(posted.total_amount),
          journalNumber: posted.journal_number,
        },
        responseLanguage: ctx.responseLanguage,
        fallbackLang: savedLang || "id",
      });
      return { handled: true, resultData: posted, replyText: rendered.text };
    }

    if (pending.type === "finance_confirm_record_batch" && isConfirm) {
      const batchRes = await executeBatchRecordPending(tx, ctx.ownerId, pending.id, payload);
      return { handled: true, resultData: batchRes.results, replyText: batchRes.replyText };
    }

    if (pending.type === "finance_confirm_settle" && isConfirm) {
      const settled = await settleSubledgerAction(tx, ctx.ownerId, payload.settleInput);
      await tx`UPDATE pending_actions SET status = 'confirmed', updated_at = now() WHERE id = ${pending.id}::uuid;`;
      const rendered = await renderLocalizedFinanceReply({
        section: "pending_settle_success",
        vars: {
          refCode: payload.refCode,
          settlementJournalNumber: settled.settlementJournalNumber,
          status: settled.subledger.status,
          outstandingAmount: fmtRp(settled.subledger.outstanding_amount),
        },
        responseLanguage: ctx.responseLanguage,
        fallbackLang: savedLang || "id",
      });
      return { handled: true, resultData: settled, replyText: rendered.text };
    }

    if (pending.type === "finance_confirm_update" && isConfirm) {
      let resultData: any;
      let summary = "";
      if (payload.targetType === "subledger") {
        resultData = await updateSubledgerDueDateAction(tx, ctx.ownerId, payload.targetId, payload.dueDate);
        summary = `${payload.summaryLabel} → ${resultData.subledger.due_date}`;
      } else if (payload.targetType === "asset") {
        resultData = await updateAssetAttributesAction(tx, ctx.ownerId, payload.targetId, {
          assetName: payload.assetName,
          usefulLifeMonths: payload.usefulLifeMonths,
          residualValue: payload.residualValue,
        });
        summary = `${resultData.asset.asset_name} (${fmtRp(resultData.asset.monthly_depreciation)}/mo)`;
      } else if (payload.targetType === "evidence") {
        resultData = await verifyEvidenceAction(tx, ctx.ownerId, payload.targetId, { verificationStatus: "verified_by_owner" });
        summary = `${payload.summaryLabel || resultData.id} ✓`;
      } else if (payload.targetType === "journal") {
        resultData = await updateJournalAction(tx, ctx.ownerId, payload.targetId, payload.updateInput);
        summary = `${payload.journalNumber} → **${fmtRp(resultData.replacementJournal.total_amount)}** (${resultData.replacementJournal.journal_number})`;
      }
      await tx`UPDATE pending_actions SET status = 'confirmed', updated_at = now() WHERE id = ${pending.id}::uuid;`;
      const rendered = await renderLocalizedFinanceReply({
        section: "pending_update_success",
        vars: { summary },
        responseLanguage: ctx.responseLanguage,
        fallbackLang: savedLang || "id",
      });
      return { handled: true, resultData, replyText: rendered.text };
    }

    if (pending.type === "finance_confirm_reverse" && isConfirm) {
      const deleted = await deleteJournalAction(tx, ctx.ownerId, payload.journalId, payload.reason);
      await tx`UPDATE pending_actions SET status = 'confirmed', updated_at = now() WHERE id = ${pending.id}::uuid;`;
      const rendered = await renderLocalizedFinanceReply({
        section: "pending_delete_success",
        vars: {
          targetJournalNumber: deleted.targetJournalNumber,
          reversalJournalNumber: deleted.reversalJournalNumber,
        },
        responseLanguage: ctx.responseLanguage,
        fallbackLang: savedLang || "id",
      });
      return { handled: true, resultData: deleted, replyText: rendered.text };
    }

    if (pending.type === "finance_confirm_reverse_bulk" && isConfirm) {
      const ids: string[] = Array.isArray(payload.journalIds) ? payload.journalIds : [];
      const reversedList: any[] = [];
      for (const jId of ids) {
        try {
          const rev = await deleteJournalAction(tx, ctx.ownerId, jId, payload.reason);
          reversedList.push(rev);
        } catch {
          // Lewati transaksi yang sudah dibalik atau punya cicilan aktif
        }
      }
      await tx`UPDATE pending_actions SET status = 'confirmed', updated_at = now() WHERE id = ${pending.id}::uuid;`;
      if (reversedList.length === 0) {
        return {
          handled: true,
          replyText: "Tidak ada transaksi yang dapat dibalik (kemungkinan sudah dibatalkan sebelumnya atau memiliki cicilan aktif).",
        };
      }
      const rendered = await renderLocalizedFinanceReply({
        section: "pending_delete_success",
        vars: {
          targetJournalNumber: `${reversedList.length} transaksi (${reversedList.map((r) => r.targetJournalNumber).slice(0, 6).join(", ")}${reversedList.length > 6 ? ", ..." : ""})`,
          reversalJournalNumber: reversedList.map((r) => r.reversalJournalNumber).slice(0, 6).join(", "),
        },
        responseLanguage: ctx.responseLanguage,
        fallbackLang: savedLang || "id",
      });
      return { handled: true, resultData: { count: reversedList.length, items: reversedList }, replyText: rendered.text };
    }

    if (pending.type === "finance_disambiguation") {
      const choices: any[] = Array.isArray(payload.options) ? payload.options : [];
      const chosenNum = extractSelectionIndex(cleanMsg, choices.length);
      if (!chosenNum) return null;
      const chosen = choices[chosenNum - 1];
      if (!chosen) return null;

      if (payload.operation === "settle_subledger") {
        const payAmount = payload.amount || chosen.amount;
        const settled = await settleSubledgerAction(tx, ctx.ownerId, {
          subledgerId: chosen.entityId,
          amount: Number(payAmount),
          channel: payload.channel || ctx.channel,
          notes: `Pelunasan pilihan #${chosenNum}: ${chosen.label}`,
        });
        await tx`UPDATE pending_actions SET status = 'confirmed', updated_at = now() WHERE id = ${pending.id}::uuid;`;
        const rendered = await renderLocalizedFinanceReply({
          section: "pending_settle_success",
          vars: {
            refCode: `#${chosenNum} (${chosen.refCode})`,
            settlementJournalNumber: settled.settlementJournalNumber,
            status: settled.subledger.status,
            outstandingAmount: fmtRp(settled.subledger.outstanding_amount),
          },
          responseLanguage: ctx.responseLanguage,
          fallbackLang: savedLang || "id",
        });
        return { handled: true, resultData: { chosen, settled }, replyText: rendered.text };
      }

      if (payload.operation === "update_subledger") {
        const prompt = await buildUpdateConfirmReply({
          detailLines: [
            `• #${chosenNum} [${chosen.refCode}] ${chosen.label}`,
            `• Due Date: ${chosen.oldDueDate || "-"} → **${payload.dueDate}**`,
          ],
          responseLanguage: ctx.responseLanguage,
          fallbackLang: savedLang,
        });
        const pid = await replacePendingFinanceAction(tx, {
          ownerId: ctx.ownerId,
          chatId: ctx.chatId,
          senderId: ctx.senderId,
          type: "finance_confirm_update",
          payload: {
            lang: prompt.lang,
            targetType: "subledger",
            targetId: chosen.entityId,
            dueDate: payload.dueDate,
            summaryLabel: `[${chosen.refCode}] ${chosen.label}`,
          },
        });
        return { handled: true, requiresConfirmation: true, pendingActionId: pid, replyText: prompt.replyText };
      }

      if (payload.operation === "reverse_journal") {
        const prompt = await buildDeleteConfirmReply({
          journalNumber: chosen.refCode,
          txDate: chosen.txDate,
          description: chosen.label,
          totalAmount: chosen.amount,
          reason: payload.reason || "Pembatalan via Chat",
          responseLanguage: ctx.responseLanguage,
          fallbackLang: savedLang,
        });
        const pid = await replacePendingFinanceAction(tx, {
          ownerId: ctx.ownerId,
          chatId: ctx.chatId,
          senderId: ctx.senderId,
          type: "finance_confirm_reverse",
          payload: {
            lang: prompt.lang,
            journalId: chosen.entityId,
            journalNumber: chosen.refCode,
            txDate: chosen.txDate,
            description: chosen.label,
            totalAmount: chosen.amount,
            reason: payload.reason || "Pembatalan via Chat",
          },
        });
        return { handled: true, requiresConfirmation: true, pendingActionId: pid, replyText: prompt.replyText };
      }

      if (payload.operation === "update_journal") {
        const origLines = await tx<{ account_id: string }[]>`
          SELECT account_id::text AS account_id FROM jurnal_baris WHERE journal_id = ${chosen.entityId}::uuid ORDER BY debit DESC;
        `;
        const nextAmount = Number(payload.newAmount ?? chosen.amount);
        const prompt = await buildUpdateConfirmReply({
          detailLines: [
            `• #${chosenNum} [${chosen.refCode}] ${chosen.txDate} — ${chosen.label}`,
            `• ${fmtRp(chosen.amount)} → **${fmtRp(nextAmount)}**`,
          ],
          responseLanguage: ctx.responseLanguage,
          fallbackLang: savedLang,
        });
        const pid = await replacePendingFinanceAction(tx, {
          ownerId: ctx.ownerId,
          chatId: ctx.chatId,
          senderId: ctx.senderId,
          type: "finance_confirm_update",
          payload: {
            lang: prompt.lang,
            targetType: "journal",
            targetId: chosen.entityId,
            journalNumber: chosen.refCode,
            updateInput: {
              txDate: payload.txDate || chosen.txDate,
              description: payload.description || chosen.label,
              reason: payload.reason || "Koreksi via Asisten Chat",
              channel: ctx.channel,
              lines: [
                { accountId: origLines[0]?.account_id, debit: nextAmount, credit: 0 },
                { accountId: origLines[origLines.length - 1]?.account_id, debit: 0, credit: nextAmount },
              ],
            },
          },
        });
        return { handled: true, requiresConfirmation: true, pendingActionId: pid, replyText: prompt.replyText };
      }
    }

    return null;
  });
}
