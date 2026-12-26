import type { OwnerRealtimeDomain } from "../realtime";

export const PRO_COPILOT_ERROR_MESSAGE =
  "Fitur Asisten Copilot AI tersedia khusus untuk akun Paket Pro aktif. Silakan upgrade paket Anda di menu Langganan.";

export interface CopilotToolStep {
  toolName: string;
  label: string;
  status: "done" | "staged" | "error";
  detail?: string;
}

export interface CopilotDiffChangeItem {
  fieldLabel: string;
  before?: string | null;
  after?: string | null;
}

export interface CopilotDiffPreview {
  domainLabel: string;
  operationLabel: string;
  riskLevel?: "standard" | "sensitive";
  riskNotice?: string;
  changes: CopilotDiffChangeItem[];
}

export interface CopilotProposalRecord {
  id: string;
  threadId: string;
  messageId: string;
  toolName: string;
  targetDomain: OwnerRealtimeDomain;
  operationKind: "create" | "update" | "delete";
  summaryTitle: string;
  diffPreview: CopilotDiffPreview;
  status: "pending" | "applied" | "rejected" | "reverted" | "expired" | "failed";
  errorMessage: string | null;
  expiresAt: string;
  appliedAt: string | null;
  revertedAt: string | null;
  createdAt: string;
}

export interface CopilotMessageRecord {
  id: string;
  threadId: string;
  role: "user" | "assistant" | "tool";
  content: string;
  toolSteps: CopilotToolStep[];
  modelUsed: string | null;
  promptTokens: number;
  completionTokens: number;
  createdAt: string;
  proposals?: CopilotProposalRecord[];
}

export interface CopilotThreadSummary {
  id: string;
  title: string;
  activeTabHint: string | null;
  lastDomains: string[];
  createdAt: string;
  updatedAt: string;
}

export interface CopilotAvailabilityStatus {
  isPro: boolean;
  isEnabled: boolean;
  isConfigured: boolean;
  locked: boolean;
  lockReason: "PRO_REQUIRED" | "DISABLED_BY_ADMIN" | "MODEL_NOT_CONFIGURED" | null;
  modelLabel: string | null;
  dailyLimit: number;
  dailyUsed: number;
  dailyRemaining: number;
}
