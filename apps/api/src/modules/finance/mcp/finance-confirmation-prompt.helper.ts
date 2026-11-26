import type { Tx } from "../../../db/client";
import type { SupportedBookingLang } from "../../chat/pipeline/booking-language.registry";
import { renderLocalizedFinanceReply, resolveFinanceLocalization } from "./finance-reply-localizer";
import { renderFinanceMarkdownTemplate } from "./finance-template.loader";

const fmtRp = (n: number | null | undefined) =>
  `Rp ${new Intl.NumberFormat("id-ID").format(Math.round(Number(n || 0)))}`;

export async function fetchAccountLabelsMap(
  tx: Tx,
  ownerId: string,
  codes: string[]
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const unique = [...new Set(codes.map((c) => String(c || "").trim()).filter(Boolean))];
  if (unique.length === 0) return map;

  const rows = await tx<{ code: string; name: string }[]>`
    SELECT code, name
    FROM accounts
    WHERE owner_id = ${ownerId}::uuid AND code = ANY(${unique}::text[]);
  `;
  for (const r of rows) {
    map.set(r.code, `${r.code} — ${r.name}`);
  }
  return map;
}

export async function buildRecordConfirmReply(params: {
  txDate?: string;
  description: string;
  amount: number;
  debitLabel: string;
  creditLabel: string;
  entryKind?: string;
  partyName?: string;
  dueDate?: string;
  ocrWarningNote?: string | null;
  merchantName?: string | null;
  responseLanguage?: string;
  userMessage?: string;
}): Promise<{ lang: SupportedBookingLang; replyText: string }> {
  const plan = resolveFinanceLocalization({
    responseLanguage: params.responseLanguage,
    userMessage: params.userMessage,
  });
  const kindSection =
    params.entryKind === "asset"
      ? "kind_asset"
      : params.entryKind === "credit_subledger"
        ? "kind_credit"
        : "kind_cash";
  const kindLabel = renderFinanceMarkdownTemplate(plan.fastLang, kindSection);

  const extraLines: string[] = [];
  if (params.partyName) {
    extraLines.push(`\n• ${params.partyName}${params.dueDate ? ` (${params.dueDate})` : ""}`);
  }
  if (params.merchantName) {
    extraLines.push(`\n• Merchant: ${params.merchantName}`);
  }

  const warningBlock = params.ocrWarningNote ? `\n\n⚠️ ${params.ocrWarningNote}` : "";
  const rendered = await renderLocalizedFinanceReply({
    section: "confirm_record",
    vars: {
      warningBlock,
      txDate: params.txDate || new Date().toISOString().slice(0, 10),
      description: params.description,
      amount: fmtRp(params.amount),
      kindLabel,
      debitLabel: params.debitLabel,
      creditLabel: params.creditLabel,
      extraLines: extraLines.join(""),
    },
    responseLanguage: params.responseLanguage,
    userMessage: params.userMessage,
  });

  return { lang: rendered.lang, replyText: rendered.text };
}

export async function buildSettleConfirmReply(params: {
  refCode: string;
  partyName: string;
  description: string;
  outstandingAmount: number;
  payAmount: number;
  txDate?: string;
  responseLanguage?: string;
  userMessage?: string;
}): Promise<{ lang: SupportedBookingLang; replyText: string }> {
  const rendered = await renderLocalizedFinanceReply({
    section: "confirm_settle",
    vars: {
      refCode: params.refCode,
      partyName: params.partyName,
      description: params.description,
      payAmount: fmtRp(params.payAmount),
      outstandingAmount: fmtRp(params.outstandingAmount),
      txDate: params.txDate || new Date().toISOString().slice(0, 10),
    },
    responseLanguage: params.responseLanguage,
    userMessage: params.userMessage,
  });
  return { lang: rendered.lang, replyText: rendered.text };
}

export async function buildUpdateConfirmReply(params: {
  detailLines: string[];
  responseLanguage?: string;
  userMessage?: string;
  fallbackLang?: SupportedBookingLang;
}): Promise<{ lang: SupportedBookingLang; replyText: string }> {
  const rendered = await renderLocalizedFinanceReply({
    section: "confirm_update",
    vars: {
      detailLines: params.detailLines.join("\n"),
    },
    responseLanguage: params.responseLanguage,
    userMessage: params.userMessage,
    fallbackLang: params.fallbackLang,
  });
  return { lang: rendered.lang, replyText: rendered.text };
}

export async function buildDeleteConfirmReply(params: {
  journalNumber: string;
  txDate: string;
  description: string;
  totalAmount: number;
  reason: string;
  responseLanguage?: string;
  userMessage?: string;
  fallbackLang?: SupportedBookingLang;
}): Promise<{ lang: SupportedBookingLang; replyText: string }> {
  const rendered = await renderLocalizedFinanceReply({
    section: "confirm_delete",
    vars: {
      journalNumber: params.journalNumber,
      txDate: params.txDate,
      description: params.description,
      totalAmount: fmtRp(params.totalAmount),
      reason: params.reason,
    },
    responseLanguage: params.responseLanguage,
    userMessage: params.userMessage,
    fallbackLang: params.fallbackLang,
  });
  return { lang: rendered.lang, replyText: rendered.text };
}
