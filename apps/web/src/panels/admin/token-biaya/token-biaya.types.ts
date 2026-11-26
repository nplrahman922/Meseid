export type AdminTokenAnalyticsPeriodKey = 'today' | '7d' | '30d' | 'month' | 'custom';
export type AdminTokenBillingFilter = 'all' | 'pro_wallet' | 'pro_unlimited' | 'free';
export type AdminTokenFeatureFilter =
	| 'all'
	| 'chat'
	| 'guardrail'
	| 'ocr'
	| 'report'
	| 'audio'
	| 'moderation'
	| 'behavior'
	| 'simulate'
	| 'translate';

export interface AdminTokenAnalyticsQuery {
	period?: AdminTokenAnalyticsPeriodKey;
	from?: string;
	to?: string;
	feature?: AdminTokenFeatureFilter;
	billingMode?: AdminTokenBillingFilter;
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
	freeTokens?: number;
	paidTokens?: number;
	avgInputTokensPerReq?: number;
	avgOutputTokensPerReq?: number;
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
	planTier: 'free' | 'pro_saldo' | 'pro_unlimited';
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

export type ProviderCreditStatus =
	| 'live_balance'
	| 'free_tier'
	| 'quota_only'
	| 'console_only'
	| 'error';

export interface AdminProviderCreditCard {
	id: string;
	providerCode: string;
	displayName: string;
	driverType: string;
	vendor: string;
	isActive: boolean;
	isBuiltInEnv: boolean;
	creditStatus: ProviderCreditStatus;
	balanceUsd: number | null;
	totalCreditsUsd: number | null;
	totalUsedUsd: number | null;
	currency: string;
	isFreeTier: boolean;
	freeDailyUsed: number | null;
	freeDailyLimit: number | null;
	freeDailyRemaining: number | null;
	quotaHint: string | null;
	note: string;
	consoleUrl: string | null;
	localRequests30d: number;
	localCostUsd30d: number;
	localTokens30d: number;
}

export interface AdminProviderCreditsResponse {
	fxRateIdr: number;
	checkedAt: string;
	totals: {
		totalLiveBalanceUsd: number;
		totalLiveUsedUsd: number;
		liveBalanceProvidersCount: number;
		totalProvidersCount: number;
	};
	providers: AdminProviderCreditCard[];
}
