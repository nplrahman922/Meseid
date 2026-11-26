import type { JournalEvidenceInput } from "../keuangan.types";
import { resolveFinanceLocalization } from "./finance-reply-localizer";
import { renderFinanceMarkdownTemplate } from "./finance-template.loader";

export interface OcrReceiptCheckInput {
  receiptAmount?: number | null;
  claimedAmount?: number | null;
  ocrConfidence?: number | null;
  merchantName?: string | null;
  receiptNo?: string | null;
  receiptDate?: string | null;
}

export interface OcrGuardDecision {
  hasWarning: boolean;
  reason?: "MISMATCH" | "LOW_CONFIDENCE";
  normalizedConfidence: number | null;
  warningNote: string | null;
  evidencePayload: JournalEvidenceInput;
}

/**
 * Mengaudit hasil scan struk/nota OCR sebelum transaksi diajukan ke `pending_actions`.
 * Mendeteksi selisih nominal (mismatch) atau confidence < 0.7 (70%) untuk ditandai di prompt konfirmasi 12 bahasa.
 */
export function evaluateOcrReceiptGuard(params: {
  channel: string;
  ocr: OcrReceiptCheckInput;
  responseLanguage?: string;
  userMessage?: string;
}): OcrGuardDecision {
  const { ocr } = params;

  let conf: number | null = null;
  if (typeof ocr.ocrConfidence === "number" && Number.isFinite(ocr.ocrConfidence)) {
    conf = ocr.ocrConfidence > 1 ? ocr.ocrConfidence / 100 : ocr.ocrConfidence;
  }

  const receiptAmt =
    typeof ocr.receiptAmount === "number" && Number.isFinite(ocr.receiptAmount)
      ? Math.round(ocr.receiptAmount)
      : null;
  const claimedAmt =
    typeof ocr.claimedAmount === "number" && Number.isFinite(ocr.claimedAmount)
      ? Math.round(ocr.claimedAmount)
      : null;

  const isMismatch =
    receiptAmt !== null && claimedAmt !== null && Math.abs(receiptAmt - claimedAmt) >= 1;
  const isLowConf = conf !== null && conf < 0.7;
  const hasWarning = isMismatch || isLowConf;
  const reason: "MISMATCH" | "LOW_CONFIDENCE" | undefined = isMismatch
    ? "MISMATCH"
    : isLowConf
      ? "LOW_CONFIDENCE"
      : undefined;

  const fmt = (n: number | null) =>
    n !== null ? `Rp ${new Intl.NumberFormat("id-ID").format(n)}` : "-";
  const lang = resolveFinanceLocalization({
    responseLanguage: params.responseLanguage,
    userMessage: params.userMessage,
  }).fastLang;

  let warningNote: string | null = null;
  if (isMismatch) {
    warningNote = renderFinanceMarkdownTemplate(lang, "ocr_mismatch", {
      claimedAmount: fmt(claimedAmt),
      receiptAmount: fmt(receiptAmt),
    });
  } else if (isLowConf) {
    const pct = conf !== null ? Math.round(conf * 100) : 0;
    warningNote = renderFinanceMarkdownTemplate(lang, "ocr_low_conf", {
      confidencePct: String(pct),
    });
  }

  const evidencePayload: JournalEvidenceInput = {
    evidenceType: "receipt_photo",
    channel: (params.channel as any) || "whatsapp",
    merchantName: ocr.merchantName || null,
    receiptNo: ocr.receiptNo || null,
    receiptDate: ocr.receiptDate || null,
    receiptAmount: receiptAmt,
    ocrConfidence: conf !== null ? Number((conf * 100).toFixed(2)) : null,
    verificationStatus: hasWarning ? "mismatch" : "matched",
    notes: isMismatch
      ? `Selisih teks (${claimedAmt}) vs struk OCR (${receiptAmt})`
      : isLowConf
        ? `Keyakinan OCR rendah (${conf !== null ? Math.round(conf * 100) : 0}%)`
        : null,
  };

  return {
    hasWarning,
    reason,
    normalizedConfidence: conf,
    warningNote,
    evidencePayload,
  };
}
