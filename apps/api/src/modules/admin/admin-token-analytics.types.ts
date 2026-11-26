export type AdminTokenAnalyticsPeriodKey = "today" | "7d" | "30d" | "month" | "custom";
export type AdminTokenBillingFilter = "all" | "pro_wallet" | "pro_unlimited" | "free";

export const ALLOWED_TOKEN_FEATURES = [
  "all",
  "chat",
  "guardrail",
  "ocr",
  "report",
  "audio",
  "moderation",
  "behavior",
  "simulate",
  "translate",
] as const;

export type AdminTokenFeatureFilter = (typeof ALLOWED_TOKEN_FEATURES)[number];

export interface AdminTokenAnalyticsQuery {
  period?: string;
  days?: string;
  from?: string;
  to?: string;
  feature?: string;
  billingMode?: string;
}

export interface NormalizedTokenAnalyticsFilter {
  periodKey: AdminTokenAnalyticsPeriodKey;
  periodLabel: string;
  fromIso: string;
  toIso: string;
  fromDate: string;
  toDate: string;
  feature: AdminTokenFeatureFilter;
  billingMode: AdminTokenBillingFilter;
}

export interface AdminTokenFxMeta {
  rateIdr: number;
  source: string | null;
  syncedAt: string | null;
}

export interface AdminTokenSummaryStats {
  requestsCount: number;
  chatRequestsCount: number;
  guardrailRequestsCount: number;
  otherRequestsCount: number;
  okCount: number;
  errorCount: number;
  timeoutCount: number;
  errorRatePct: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  freeTokens: number;
  paidTokens: number;
  avgInputTokensPerReq: number;
  avgOutputTokensPerReq: number;
  providerCostUsd: number;
  billedCostUsd: number;
  marginUsd: number;
  estimatedCostUsd: number;
  avgLatencyMs: number;
  p95LatencyMs: number;
}

export interface AdminLedgerReconciliation {
  proDeductedUsd: number;
  proUnlimitedSubsidyUsd: number;
  freeSubsidyUsd: number;
  overageUncollectedUsd: number;
  adminGrantUsd: number;
  totalSubsidyUsd: number;
}

export interface AdminTokenDailyTrendPoint {
  date: string;
  requestsCount: number;
  errorCount: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  providerCostUsd: number;
  billedCostUsd: number;
  walletDeductedUsd: number;
}

export interface AdminModelTelemetryRow {
  model: string;
  feature: string;
  isGuardrail: boolean;
  requestsCount: number;
  okCount: number;
  errorCount: number;
  timeoutCount: number;
  errorRatePct: number;
  trafficSharePct: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  providerCostUsd: number;
  billedCostUsd: number;
  marginUsd: number;
  avgLatencyMs: number;
  p95LatencyMs: number;
}

export interface AdminFeatureBreakdownRow {
  feature: string;
  requestsCount: number;
  totalTokens: number;
  providerCostUsd: number;
  billedCostUsd: number;
  costSharePct: number;
  avgLatencyMs: number;
  errorRatePct: number;
}

export interface AdminTopTokenOwnerRow {
  ownerId: string;
  businessName: string;
  email: string;
  status: string;
  planTier: "free" | "pro_saldo" | "pro_unlimited";
  requestsCount: number;
  errorCount: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  providerCostUsd: number;
  billedCostUsd: number;
  marginUsd: number;
  totalCreditUsd: number;
  avgLatencyMs: number;
}

export interface AdminTokenAnalyticsPayload {
  period: {
    key: AdminTokenAnalyticsPeriodKey;
    label: string;
    fromIso: string;
    toIso: string;
    fromDate: string;
    toDate: string;
  };
  filters: {
    feature: AdminTokenFeatureFilter;
    billingMode: AdminTokenBillingFilter;
  };
  fx: AdminTokenFxMeta;
  summary: AdminTokenSummaryStats;
  reconciliation: AdminLedgerReconciliation;
  dailyTrend: AdminTokenDailyTrendPoint[];
  models: AdminModelTelemetryRow[];
  byFeature: AdminFeatureBreakdownRow[];
  topOwners: AdminTopTokenOwnerRow[];
  generatedAt: string;
}
