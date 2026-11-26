import type { Tx } from "../../../db/client";
import type { SupportedBookingLang } from "../../chat/pipeline/booking-language.registry";
import { createTemplateDocumentAction } from "../../documents/actions/create-template-document.action";
import { downloadDocumentAction } from "../../documents/actions/download-document.action";
import { exportFinanceDocumentAction } from "../../documents/actions/export-finance-document.action";
import { patchDocumentFieldsLocked } from "../../documents/actions/patch-document-fields.action";
import { revertDocumentVersionLocked } from "../../documents/actions/revert-document-version.action";
import { buildCanonicalSnapshot } from "../../documents/general/doc-templates.registry";
import { resolveReportGranularity } from "../../documents/renderers/finance-pdf.renderer";
import { formatDriveArchiveLinksFooter } from "../../documents/storage/document-storage.adapter";
import { updateTaxNtpnAction } from "../actions/update-tax-ntpn.action";
import { replacePendingFinanceAction } from "./finance-pending-store.helper";
import { renderLocalizedFinanceReply } from "./finance-reply-localizer";
import type { FinanceMcpContext, FinanceMcpExecutionResult } from "./finance-mcp.types";

const fmtRp = (n: number) => `Rp ${new Intl.NumberFormat("id-ID").format(Math.round(Number(n || 0)))}`;

export async function stageExportReportConfirmation(
  tx: Tx,
  ctx: FinanceMcpContext,
  args: Record<string, any>
): Promise<FinanceMcpExecutionResult> {
  const periodStart = String(args.periodStart || "").trim();
  const periodEnd = String(args.periodEnd || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(periodStart) || !/^\d{4}-\d{2}-\d{2}$/.test(periodEnd)) {
    throw new Error("Format tanggal ekspor wajib YYYY-MM-DD.");
  }
  if (periodEnd < periodStart) {
    throw new Error("Tanggal akhir (periodEnd) tidak boleh lebih awal dari tanggal mulai (periodStart).");
  }

  const format = args.format === "xlsx" ? "xlsx" : "pdf";
  const granularity = resolveReportGranularity(periodStart, periodEnd, args.granularity || "auto");
  const rendered = await renderLocalizedFinanceReply({
    section: "confirm_export",
    vars: {
      format: format.toUpperCase(),
      periodStart,
      periodEnd,
      granularity,
    },
    responseLanguage: ctx.responseLanguage,
    userMessage: ctx.userMessage,
  });

  const pendingId = await replacePendingFinanceAction(tx, {
    ownerId: ctx.ownerId,
    chatId: ctx.chatId,
    senderId: ctx.senderId,
    type: "finance_confirm_export",
    payload: {
      lang: rendered.lang,
      exportInput: { periodStart, periodEnd, format, granularity },
    },
  });

  return {
    handled: true,
    requiresConfirmation: true,
    pendingActionId: pendingId,
    executedTool: "finance_export_period_report",
    replyText: rendered.text,
  };
}

export async function stageTaxNtpnConfirmation(
  tx: Tx,
  ctx: FinanceMcpContext,
  args: Record<string, any>
): Promise<FinanceMcpExecutionResult> {
  const taxYear = Number(args.taxYear || new Date().getFullYear());
  const monthNo = Number(args.monthNo || 1);
  const paymentStatus = String(args.paymentStatus || "paid");
  const ntpnCode = args.ntpnCode ? String(args.ntpnCode).trim() : null;
  const paidAmount = args.paidAmount != null ? Number(args.paidAmount) : null;

  const ntpnParts: string[] = [];
  if (ntpnCode) ntpnParts.push(`NTPN: ${ntpnCode}`);
  if (paidAmount != null && Number.isFinite(paidAmount)) ntpnParts.push(fmtRp(paidAmount));
  const ntpnInfo = ntpnParts.length > 0 ? ` (${ntpnParts.join(" — ")})` : "";

  const rendered = await renderLocalizedFinanceReply({
    section: "confirm_tax_ntpn",
    vars: {
      monthNo: String(monthNo),
      taxYear: String(taxYear),
      paymentStatus,
      ntpnInfo,
    },
    responseLanguage: ctx.responseLanguage,
    userMessage: ctx.userMessage,
  });

  const pendingId = await replacePendingFinanceAction(tx, {
    ownerId: ctx.ownerId,
    chatId: ctx.chatId,
    senderId: ctx.senderId,
    type: "finance_confirm_tax_ntpn",
    payload: {
      lang: rendered.lang,
      taxInput: {
        taxYear,
        monthNo,
        paymentStatus,
        ntpnCode,
        paidAmount,
        paidAt: args.paidAt || null,
        notes: args.notes || null,
      },
    },
  });

  return {
    handled: true,
    requiresConfirmation: true,
    pendingActionId: pendingId,
    executedTool: "finance_update_tax_ntpn",
    replyText: rendered.text,
  };
}

export async function stageDocCreateConfirmation(
  tx: Tx,
  ctx: FinanceMcpContext,
  args: Record<string, any>
): Promise<FinanceMcpExecutionResult> {
  const [ownerRow] = await tx<{ business_name: string }[]>`
    SELECT business_name FROM owners WHERE id = ${ctx.ownerId}::uuid LIMIT 1;
  `;
  const templateKey = String(args.templateKey || "invoice");
  const outputFormat = args.outputFormat === "docx" ? "docx" : "pdf";
  const snap = buildCanonicalSnapshot(
    templateKey,
    args.fields || {},
    ownerRow?.business_name || "Bisnis Saya"
  );

  const extraParts: string[] = [`${snap.items.length} item`];
  if (snap.paymentMethod) extraParts.push(snap.paymentMethod);

  const rendered = await renderLocalizedFinanceReply({
    section: "confirm_doc_action",
    vars: {
      actionTitle: templateKey.toUpperCase(),
      templateLabel: `${templateKey.toUpperCase()} (${outputFormat.toUpperCase()})`,
      recipientName: snap.recipient.name,
      amount: fmtRp(snap.totalAmount),
      extraInfo: ` (${extraParts.join(" · ")})`,
    },
    responseLanguage: ctx.responseLanguage,
    userMessage: ctx.userMessage,
  });

  const pendingId = await replacePendingFinanceAction(tx, {
    ownerId: ctx.ownerId,
    chatId: ctx.chatId,
    senderId: ctx.senderId,
    type: "finance_confirm_doc_action",
    payload: {
      lang: rendered.lang,
      op: "create",
      templateKey: snap.templateKey,
      title: args.title || undefined,
      outputFormat,
      fields: args.fields || {},
      summaryLabel: `${snap.templateKey.toUpperCase()} ${snap.recipient.name}`,
    },
  });

  return {
    handled: true,
    requiresConfirmation: true,
    pendingActionId: pendingId,
    executedTool: "doc_create_from_template",
    replyText: rendered.text,
  };
}

export async function stageDocMutationConfirmation(
  tx: Tx,
  ctx: FinanceMcpContext,
  args: Record<string, any>
): Promise<FinanceMcpExecutionResult> {
  const documentId = String(args.documentId || "").trim();
  const mode = args.mode === "revert" || args.targetVersionNo ? "revert" : "patch";
  const [docRow] = await tx<any[]>`
    SELECT d.id::text AS id, d.title, d.mime, d.kind,
           COALESCE((SELECT MAX(v.version_no) FROM document_versions v WHERE v.document_id = d.id), 1)::int AS latest_version_no
    FROM documents d
    WHERE d.id = ${documentId}::uuid AND d.owner_id = ${ctx.ownerId}::uuid
    LIMIT 1;
  `;
  if (!docRow) {
    throw new Error("Dokumen tidak ditemukan atau bukan milik usaha ini.");
  }

  const outputFormat =
    args.outputFormat || (docRow.mime?.includes("wordprocessingml") ? "docx" : "pdf");
  const actionTitle = mode === "revert" ? `Revert → v${args.targetVersionNo}` : "Update / Patch";

  const rendered = await renderLocalizedFinanceReply({
    section: "confirm_doc_action",
    vars: {
      actionTitle,
      templateLabel: `${String(docRow.kind || "dokumen").toUpperCase()} (${String(outputFormat).toUpperCase()})`,
      recipientName: docRow.title,
      amount: `v${docRow.latest_version_no}`,
      extraInfo: args.changeNote ? ` — ${args.changeNote}` : "",
    },
    responseLanguage: ctx.responseLanguage,
    userMessage: ctx.userMessage,
  });

  const pendingId = await replacePendingFinanceAction(tx, {
    ownerId: ctx.ownerId,
    chatId: ctx.chatId,
    senderId: ctx.senderId,
    type: "finance_confirm_doc_action",
    payload: {
      lang: rendered.lang,
      op: mode,
      documentId,
      fields: args.fields || {},
      targetVersionNo: args.targetVersionNo ? Number(args.targetVersionNo) : undefined,
      title: args.title || undefined,
      outputFormat,
      changeNote: args.changeNote || undefined,
      summaryLabel: docRow.title,
    },
  });

  return {
    handled: true,
    requiresConfirmation: true,
    pendingActionId: pendingId,
    executedTool: "doc_patch_or_revert",
    replyText: rendered.text,
  };
}

export async function executePendingExportDocOrTax(
  tx: Tx,
  ctx: FinanceMcpContext,
  pendingId: string,
  pendingType: string,
  payload: any,
  savedLang?: SupportedBookingLang
): Promise<FinanceMcpExecutionResult | null> {
  if (pendingType === "finance_confirm_export") {
    const exp = await exportFinanceDocumentAction(tx, ctx.ownerId, payload.exportInput);
    const file = await downloadDocumentAction(tx, ctx.ownerId, exp.documentId, exp.versionNo);
    await tx`UPDATE pending_actions SET status = 'confirmed', updated_at = now() WHERE id = ${pendingId}::uuid;`;
    const rendered = await renderLocalizedFinanceReply({
      section: "pending_export_success",
      vars: {
        format: exp.format.toUpperCase(),
        periodStart: exp.periodStart,
        periodEnd: exp.periodEnd,
        versionNo: String(exp.versionNo),
        driveLinks: formatDriveArchiveLinksFooter(exp.driveWebViewLink, exp.driveFolderWebViewLink),
      },
      responseLanguage: ctx.responseLanguage,
      fallbackLang: savedLang || "id",
    });
    return {
      handled: true,
      executedTool: "finance_export_period_report",
      resultData: exp,
      attachments: [
        {
          file_name: file.fileName,
          mime_type: file.mime,
          data_base64: Buffer.from(file.bytes).toString("base64"),
          document_id: exp.documentId,
          version_no: exp.versionNo,
        },
      ],
      replyText: rendered.text,
    };
  }

  if (pendingType === "finance_confirm_doc_action") {
    let docRes: any;
    if (payload.op === "create") {
      docRes = await createTemplateDocumentAction(tx, ctx.ownerId, {
        templateKey: payload.templateKey,
        title: payload.title,
        outputFormat: payload.outputFormat || "pdf",
        fields: payload.fields || {},
      });
    } else if (payload.op === "revert") {
      docRes = await revertDocumentVersionLocked(ctx.ownerId, ctx.userId, {
        documentId: payload.documentId,
        targetVersionNo: Number(payload.targetVersionNo),
        outputFormat: payload.outputFormat,
      });
    } else {
      docRes = await patchDocumentFieldsLocked(ctx.ownerId, ctx.userId, {
        documentId: payload.documentId,
        fields: payload.fields || {},
        title: payload.title,
        outputFormat: payload.outputFormat,
        changeNote: payload.changeNote,
      });
    }

    const file = await downloadDocumentAction(tx, ctx.ownerId, docRes.documentId, docRes.versionNo);
    await tx`UPDATE pending_actions SET status = 'confirmed', updated_at = now() WHERE id = ${pendingId}::uuid;`;
    const rendered = await renderLocalizedFinanceReply({
      section: "pending_doc_success",
      vars: {
        title: docRes.title,
        versionNo: String(docRes.versionNo),
        driveLinks: formatDriveArchiveLinksFooter(docRes.driveWebViewLink, docRes.driveFolderWebViewLink),
      },
      responseLanguage: ctx.responseLanguage,
      fallbackLang: savedLang || "id",
    });
    return {
      handled: true,
      executedTool: payload.op === "create" ? "doc_create_from_template" : "doc_patch_or_revert",
      resultData: docRes,
      attachments: [
        {
          file_name: file.fileName,
          mime_type: file.mime,
          data_base64: Buffer.from(file.bytes).toString("base64"),
          document_id: docRes.documentId,
          version_no: docRes.versionNo,
        },
      ],
      replyText: rendered.text,
    };
  }

  if (pendingType === "finance_confirm_tax_ntpn") {
    const updated = await updateTaxNtpnAction(tx, ctx.ownerId, payload.taxInput);
    await tx`UPDATE pending_actions SET status = 'confirmed', updated_at = now() WHERE id = ${pendingId}::uuid;`;
    const ntpnInfo = updated.ntpn_code ? ` (NTPN: ${updated.ntpn_code})` : "";
    const rendered = await renderLocalizedFinanceReply({
      section: "pending_tax_ntpn_success",
      vars: {
        monthNo: String(updated.month_no),
        taxYear: String(updated.tax_year),
        paymentStatus: updated.payment_status,
        ntpnInfo,
      },
      responseLanguage: ctx.responseLanguage,
      fallbackLang: savedLang || "id",
    });
    return {
      handled: true,
      executedTool: "finance_update_tax_ntpn",
      resultData: updated,
      replyText: rendered.text,
    };
  }

  return null;
}
