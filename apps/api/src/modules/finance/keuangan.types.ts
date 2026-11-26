export type JournalSource = "text" | "ocr" | "manual";
export type FinanceChannel = "whatsapp" | "telegram" | "dashboard";
export type EvidenceType = "receipt_photo" | "transfer_slip" | "invoice_pdf" | "manual_note";
export type EvidenceStatus = "matched" | "mismatch" | "missing_receipt" | "verified_by_owner";
export type SubledgerStatus = "unpaid" | "partially_paid" | "paid" | "overdue" | "voided";
export type AssetStatus = "active" | "sold" | "disposed";
export type TaxPaymentStatus = "unpaid" | "paid" | "exempt_under_500m";

export interface JournalLineInput {
  accountId?: string;
  accountCode?: string;
  debit: number;
  credit: number;
  memo?: string;
  partyId?: string;
  partyName?: string;
  partyType?: "customer" | "supplier";
  dueDate?: string;
}

export interface JournalEvidenceInput {
  documentId?: string | null;
  evidenceType: EvidenceType;
  channel?: FinanceChannel;
  merchantName?: string | null;
  receiptNo?: string | null;
  receiptDate?: string | null;
  receiptAmount?: number | null;
  ocrConfidence?: number | null;
  verificationStatus?: EvidenceStatus;
  notes?: string | null;
}

export interface PostJournalInput {
  txDate?: string;
  description: string;
  source?: JournalSource;
  sourceRef?: string | null;
  channel?: FinanceChannel;
  lines: JournalLineInput[];
  evidence?: JournalEvidenceInput;
}

export interface UpdateJournalInput {
  txDate?: string;
  description?: string;
  reason?: string;
  source?: JournalSource;
  channel?: FinanceChannel;
  lines: JournalLineInput[];
}

export interface VerifyEvidenceInput {
  verificationStatus: EvidenceStatus;
  receiptAmount?: number | null;
  merchantName?: string | null;
  receiptNo?: string | null;
  receiptDate?: string | null;
  notes?: string | null;
}

export interface SettleSubledgerInput {
  subledgerId: string;
  amount?: number;
  dueDate?: string | null;
  cashAccountId?: string;
  cashAccountCode?: string;
  txDate?: string;
  channel?: FinanceChannel;
  notes?: string;
}

export interface UpsertAssetInput {
  assetId?: string;
  assetCode?: string;
  assetName?: string;
  category?: string;
  accountId?: string;
  accountCode?: string;
  acquisitionDate?: string;
  acquisitionCost?: number;
  residualValue?: number;
  usefulLifeMonths?: number;
  depreciationMethod?: "straight_line" | "none";
  status?: AssetStatus;
  disposalDate?: string | null;
  notes?: string | null;
  purchaseJournalId?: string | null;
  createPurchaseJournal?: boolean;
  paymentMode?: "cash" | "credit";
  creditAccountId?: string;
  cashAccountId?: string;
  partyId?: string;
  dueDate?: string;
  channel?: FinanceChannel;
}

export interface UpdateTaxNtpnInput {
  taxYear: number;
  monthNo: number;
  paymentStatus: TaxPaymentStatus;
  ntpnCode?: string | null;
  paidAmount?: number | null;
  paidAt?: string | null;
  notes?: string | null;
}

export interface DisambiguationOption {
  number: number;
  entityType: "journal" | "subledger" | "asset";
  entityId: string;
  refCode: string;
  txDate: string;
  label: string;
  amount: number;
  status: string;
}
