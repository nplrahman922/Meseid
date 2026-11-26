export interface GovernanceOwnerRow {
	ownerId: string;
	businessName: string;
	email: string;
	businessType: string;
	status: string;
	suspendedReason: string | null;
	planTier: string;
	whatsappConnected: number;
	telegramConnected: number;
	createdAt: string;
}

export interface GovernanceOwnersListResponse {
	items: GovernanceOwnerRow[];
	summary: {
		totalOwners: number;
		activeOwners: number;
		suspendedOwners: number;
	};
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

export interface AdminAuditLogsResponse {
	items: AdminAuditLogItem[];
	availableActions: string[];
	pagination: {
		page: number;
		limit: number;
		total: number;
		totalPages: number;
	};
}
