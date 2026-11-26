export interface AdminFxSnapshot {
	rawRateIdr: number;
	fxBufferPct: number;
	appliedRateIdr: number;
	roundingStepIdr: number;
	source: string;
	fetchedAt: string | null;
	isStale?: boolean;
}

export interface AdminPlanPriceItem {
	id: string;
	planId: string;
	planName: string;
	displayName: string;
	billingPeriod: 'monthly' | 'yearly';
	basePriceUsd: number;
	monthlyCreditUsd: number;
	defaultBasePriceUsd: number;
	defaultMonthlyCreditUsd: number;
	durationDays: number;
	autoPriceIdr: number;
	manualPriceIdr: number | null;
	pricingMode: 'auto_fx' | 'manual';
	isModifiedFromDefault: boolean;
	priceIdr: number;
	features: Record<string, any>;
}

export interface AdminTopupPackageItem {
	id: string;
	packageCode: string;
	displayName: string;
	basePriceUsd: number;
	creditUsdAmount: number;
	defaultBasePriceUsd: number;
	defaultCreditUsdAmount: number;
	bonusUsd: number;
	durationDays: number;
	isActive: boolean;
	autoPriceIdr: number;
	manualPriceIdr: number | null;
	pricingMode: 'auto_fx' | 'manual';
	isModifiedFromDefault: boolean;
	priceIdr: number;
	allowedPaymentChannels: string[] | null;
}

export interface AdminFxAndPricingPayload {
	fx: AdminFxSnapshot;
	plans: AdminPlanPriceItem[];
	topupPackages: AdminTopupPackageItem[];
}

export interface FreeQuotaPolicyItem {
	id: string;
	policy_code: string;
	display_name: string;
	promo_label: string | null;
	scope_type: 'global' | 'owner';
	owner_id: string | null;
	daily_credit_usd: string | number;
	weekly_credit_usd: string | number;
	reset_weekday: number;
	exhausted_behavior: 'pause_ai' | 'deterministic_only';
	is_unlimited: boolean;
	promo_starts_at: string | null;
	promo_ends_at: string | null;
	is_active: boolean;
	priority: number;
	notes: string | null;
	updated_at: string;
}

export interface UpsertFreePolicyPayload {
	policyCode: string;
	displayName: string;
	promoLabel?: string | null;
	scopeType?: 'global' | 'owner';
	ownerId?: string | null;
	dailyCreditUsd?: number;
	weeklyCreditUsd?: number;
	exhaustedBehavior?: 'pause_ai' | 'deterministic_only';
	isUnlimited?: boolean;
	promoStartsAt?: string | null;
	promoEndsAt?: string | null;
	isActive?: boolean;
	priority?: number;
	notes?: string | null;
}

export interface AdminPaymentHistoryItem {
	id: string;
	ownerId: string | null;
	businessName: string;
	email: string;
	orderId: string;
	productType: string;
	grossAmountIdr: number;
	basePriceUsd: number | null;
	pricingMode: string;
	paymentType: string | null;
	status: string;
	signatureVerified: boolean;
	createdAt: string;
	updatedAt: string;
}

export interface AdminPaymentsListResponse {
	items: AdminPaymentHistoryItem[];
	pagination: {
		page: number;
		limit: number;
		total: number;
		totalPages: number;
	};
	summary: {
		totalOrders: number;
		paidOrders: number;
		pendingOrders: number;
		failedOrders: number;
		totalPaidIdr: number;
	};
}
