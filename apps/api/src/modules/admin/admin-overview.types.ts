export type AdminOverviewPeriodKey = "today" | "7d" | "30d" | "month";

export interface AdminOverviewPeriodMeta {
  key: AdminOverviewPeriodKey;
  label: string;
  fromIso: string;
  toIso: string;
}

export interface AdminOverviewOwnerStats {
  users: number;
  owners: number;
  activeOwners: number;
  suspendedOwners: number;
  onboardingCompletedOwners: number;
  freeOwners: number;
  proSaldoOwners: number;
  proUnlimitedOwners: number;
  newOwnersInPeriod: number;
}

export interface AdminOverviewChannelsStats {
  whatsappConnected: number;
  whatsappDisconnected: number;
  whatsappTotal: number;
  telegramConnected: number;
  telegramDisconnected: number;
  telegramTotal: number;
}

export interface AdminOverviewTopModel {
  model: string;
  requestsCount: number;
  totalTokens: number;
  providerCostUsd: number;
  billedCostUsd: number;
  avgLatencyMs: number;
}

export interface AdminOverviewDailyAiPoint {
  date: string;
  requestsCount: number;
  totalTokens: number;
  providerCostUsd: number;
  billedCostUsd: number;
}

export interface AdminOverviewAiStats {
  requestsCount: number;
  chatRequestsCount: number;
  guardrailRequestsCount: number;
  failedRequestsCount: number;
  avgLatencyMs: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  providerCostUsd: number;
  billedCostUsd: number;
  marginUsd: number;
  estimatedCostUsd: number;
  fxRateIdr: number;
  topModels: AdminOverviewTopModel[];
  dailyTrend: AdminOverviewDailyAiPoint[];
}

export interface AdminOverviewRevenueStats {
  paidOrdersCount: number;
  pendingOrdersCount: number;
  failedOrdersCount: number;
  grossIdr: number;
  subscriptionPaidIdr: number;
  topupPaidIdr: number;
  activeProSubscriptions: number;
}

export interface AdminOverviewErrorComponent {
  component: string;
  level: string;
  count: number;
  lastOccurredAt: string | null;
}

export interface AdminOverviewAlertItem {
  id: string;
  severity: "low" | "medium" | "high" | "critical";
  title: string;
  description: string;
  status: string;
  createdAt: string;
}

export interface AdminOverviewHealthStats {
  openAlertsCount: number;
  criticalAlertsCount: number;
  highAlertsCount: number;
  errors24hTotal: number;
  warnings24hTotal: number;
  errors24hByComponent: AdminOverviewErrorComponent[];
  recentOpenAlerts: AdminOverviewAlertItem[];
}

export interface AdminServiceProbe {
  status: "healthy" | "degraded" | "offline" | "disabled";
  latencyMs: number | null;
  detail?: string;
}

export interface AdminOverviewServicesHealth {
  database: AdminServiceProbe;
  redis: AdminServiceProbe;
  botGateway: AdminServiceProbe & {
    whatsappActiveSessions?: number;
    telegramActiveBots?: number;
  };
  fxRateIdr: number;
  fxSource: string | null;
  lastFxSyncAt: string | null;
  aiModelsTotal: number;
  aiModelsEnabled: number;
  lastAiCatalogSyncAt: string | null;
}

export interface AdminOverviewPayload {
  period: AdminOverviewPeriodMeta;
  stats: AdminOverviewOwnerStats;
  channels: AdminOverviewChannelsStats;
  ai: AdminOverviewAiStats;
  revenue: AdminOverviewRevenueStats;
  health: AdminOverviewHealthStats;
  services: AdminOverviewServicesHealth;
  generatedAt: string;
}
