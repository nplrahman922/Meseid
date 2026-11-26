export interface SuspendOwnerResult {
  ownerId: string;
  businessName: string;
  email: string;
  status: "suspended";
  reason: string;
  channelsDisconnected: {
    whatsapp: boolean;
    telegram: boolean;
  };
}

export interface UnsuspendOwnerResult {
  ownerId: string;
  businessName: string;
  email: string;
  status: "active";
  reason: string;
}

export interface AdminAuditLogItem {
  id: string;
  action: string;
  adminId: string | null;
  adminEmail: string | null;
  targetOwnerId: string | null;
  targetBusinessName: string | null;
  reason: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface AdminAuditLogsQuery {
  action?: string;
  search?: string;
  page?: number | string;
  limit?: number | string;
}
