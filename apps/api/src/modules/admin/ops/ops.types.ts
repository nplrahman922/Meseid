export type AdminAlertSeverity = "low" | "medium" | "high" | "critical";
export type AdminAlertStatus = "open" | "acknowledged" | "resolved";
export type AdminSystemLogLevel = "debug" | "info" | "warn" | "error" | "fatal";

export interface AdminAlertItem {
  id: string;
  severity: AdminAlertSeverity;
  title: string;
  description: string;
  status: AdminAlertStatus;
  createdAt: string;
  updatedAt: string;
}

export interface AdminSystemHealthRow {
  component: string;
  level: AdminSystemLogLevel;
  errorCount: number;
  lastOccurredAt: string | null;
}

export interface AdminLiveComponentHealth {
  id: string;
  label: string;
  componentFilter: string | null;
  status: "healthy" | "degraded" | "offline" | "disabled";
  latencyMs: number | null;
  detail: string;
  errors24h: number;
  warns24h: number;
  lastActivityAt: string | null;
}

export interface AdminSystemLogItem {
  id: string;
  level: AdminSystemLogLevel;
  component: string;
  code: string;
  message: string;
  metadata: Record<string, any>;
  createdAt: string;
}

export interface AdminChannelHealthRow {
  ownerId: string;
  businessName: string;
  email: string;
  ownerStatus: string;
  channelType: "whatsapp" | "telegram" | "google";
  connectionId: string;
  status: string;
  updatedAt: string | null;
  detailHint: string | null;
}
