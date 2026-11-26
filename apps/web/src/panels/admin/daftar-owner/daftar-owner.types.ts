export type AdminOwnerStatusFilter = 'all' | 'active' | 'suspended';
export type AdminOwnerPlanFilter = 'all' | 'free' | 'pro_saldo' | 'pro_unlimited';
export type AdminOwnerSortKey = 'newest' | 'usage_30d' | 'credit_desc';
export type AdminOwnerPlanTier = 'free' | 'pro_saldo' | 'pro_unlimited';
export type AdminGoogleConnectionStatus = 'connected' | 'revoked' | 'error' | 'disconnected';

export interface ListAdminOwnersQuery {
	search?: string;
	status?: AdminOwnerStatusFilter;
	plan?: AdminOwnerPlanFilter;
	sort?: AdminOwnerSortKey;
	page?: number;
	limit?: number;
}

export interface AdminOwnerListItem {
	ownerId: string;
	userId: string;
	email: string;
	businessName: string;
	businessType: string;
	timezone: string;
	status: string;
	suspendedReason: string | null;
	onboardingCompleted: boolean;
	planTier: AdminOwnerPlanTier;
	planName: string;
	subscriptionStatus: string;
	subscriptionEndsAt: string | null;
	proIsUnlimited: boolean;
	whatsappConnected: number;
	whatsappTotal: number;
	telegramConnected: number;
	telegramTotal: number;
	googleStatus: AdminGoogleConnectionStatus;
	includedBalanceUsd: number;
	topupBalanceUsd: number;
	totalCreditUsd: number;
	aiRequests30d: number;
	aiTokens30d: number;
	createdAt: string;
}

export interface AdminOwnersSummaryCounts {
	totalOwners: number;
	activeOwners: number;
	suspendedOwners: number;
	freeOwners: number;
	proSaldoOwners: number;
	proUnlimitedOwners: number;
}

export interface ListAdminOwnersResult {
	items: AdminOwnerListItem[];
	pagination: {
		page: number;
		limit: number;
		total: number;
		totalPages: number;
	};
	summary: AdminOwnersSummaryCounts;
	fxRateIdr: number;
}

export interface AdminOwnerDetailChannel {
	id: string;
	channel: string;
	status: string;
}

export interface AdminOwnerDetailLot {
	id: string;
	source: string;
	packageCode: string | null;
	purchasedUsd: number;
	remainingUsd: number;
	expiresAt: string | null;
	status: string;
	createdAt: string;
}

export interface AdminOwnerDetailPayment {
	id: string;
	orderId: string;
	productType: string;
	grossAmount: number;
	status: string;
	createdAt: string;
}

export interface AdminOwnerDetailPayload {
	owner: {
		ownerId: string;
		userId: string;
		email: string;
		userStatus: string;
		businessName: string;
		businessType: string;
		timezone: string;
		status: string;
		suspendedReason: string | null;
		onboardingCompleted: boolean;
		createdAt: string;
		updatedAt: string;
	};
	subscription: {
		planTier: AdminOwnerPlanTier;
		planName: string;
		status: string;
		currentPeriodStart: string | null;
		currentPeriodEnd: string | null;
		cancelAtPeriodEnd: boolean;
		proIsUnlimited: boolean;
	};
	wallet: {
		includedBalanceUsd: number;
		includedAllowanceUsd: number;
		includedResetsAt: string | null;
		topupBalanceUsd: number;
		totalCreditUsd: number;
		dailySpentUsd: number;
		freeWeeklySpentUsd: number;
		fxRateIdr: number;
		activeLots: AdminOwnerDetailLot[];
	};
	channels: AdminOwnerDetailChannel[];
	google: {
		status: AdminGoogleConnectionStatus;
		hasCalendarScope: boolean;
		hasDriveScope: boolean;
		updatedAt: string | null;
	};
	usage30d: {
		requestsCount: number;
		totalTokens: number;
		providerCostUsd: number;
		billedCostUsd: number;
		avgLatencyMs: number;
	};
	recentPayments: AdminOwnerDetailPayment[];
}

export interface GrantOwnerCreditInput {
	ownerId: string;
	amountUsd: number;
	expiresDays?: number;
	reason?: string;
}

export interface SetOwnerProModeInput {
	ownerId: string;
	isUnlimited: boolean;
	reason?: string;
}
