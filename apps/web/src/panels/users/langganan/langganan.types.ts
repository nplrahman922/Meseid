export type BillingInterval = 'monthly' | 'yearly';

export interface WalletSnapshot {
	tier: 'gratis' | 'pro';
	isPro: boolean;
	isProExpired: boolean;
	proIsUnlimited: boolean;
	includedBalanceUsd: number;
	includedAllowanceUsd: number;
	includedResetsAt: string | null;
	topupActiveUsd: number;
	topupFrozenUsd: number;
	totalProCreditUsd: number;
	creditExhausted: boolean;
	dailySpentUsd: number;
	dailyResetsAt: string | null;
	freePolicyCode: string;
	freePromoLabel: string | null;
	freePromoEndsAt: string | null;
	freeIsUnlimited: boolean;
	freeDailyLimitUsd: number;
	freeDailyRemainingUsd: number;
	freeWeeklyLimitUsd: number;
	freeWeeklySpentUsd: number;
	freeWeeklyRemainingUsd: number;
	freeWeeklyResetsAt: string | null;
	freeExhaustedBehavior: 'pause_ai' | 'deterministic_only';
	currentPeriodEnd: string | null;
}

export interface FxQuoteInfo {
	rawRateIdr: number;
	fxBufferPct: number;
	appliedRateIdr: number;
	roundingStepIdr: number;
	source: string;
	fetchedAt: string;
}

export interface BillingSummaryData {
	subscription: {
		planName: string;
		displayName: string;
		status: string;
		isPro: boolean;
		isProExpired: boolean;
		currentPeriodStart: string | null;
		currentPeriodEnd: string | null;
	};
	wallet: WalletSnapshot;
	fx: FxQuoteInfo;
	midtrans: {
		configured: boolean;
		clientKey: string;
		isProduction: boolean;
	};
}

export interface LivePlanPriceItem {
	planName: string;
	displayName: string;
	billingPeriod: string;
	basePriceUsd: number;
	monthlyCreditUsd: number;
	durationDays: number;
	priceIdr: number;
}

export interface LiveTopupPackageItem {
	packageCode: string;
	displayName: string;
	basePriceUsd: number;
	creditUsdAmount: number;
	bonusUsd: number;
	durationDays: number;
	priceIdr: number;
	allowedPaymentChannels: string[] | null;
}

export interface BillingPackagesData {
	fx: FxQuoteInfo;
	plans: LivePlanPriceItem[];
	topupPackages: LiveTopupPackageItem[];
}

export interface PaymentHistoryItem {
	id: string;
	orderId: string;
	productType: 'subscription' | 'topup';
	grossAmountIdr: number;
	status: string;
	signatureVerified: boolean;
	basePriceUsd: number | null;
	creditUsdAmount: number | null;
	fxRateLocked: number | null;
	quoteExpiresAt: string | null;
	billingPeriod: string | null;
	packageCode: string | null;
	activated: boolean;
	createdAt: string;
}

export interface CreditLedgerItem {
	id: string;
	orderId: string | null;
	requestId: string | null;
	entryType: string;
	amountUsd: number;
	providerCostUsd: number;
	billedCostUsd: number;
	balanceAfterUsd: number;
	description: string;
	actorType: string;
	createdAt: string;
}

export interface CheckoutSessionResult {
	orderId: string;
	productType: 'subscription' | 'topup';
	basePriceUsd: number;
	creditUsdAmount: number;
	lockedAmountIdr: number;
	fxRateLocked: number;
	quoteExpiresAt: string;
	allowedPaymentChannels: string[] | null;
	snapToken: string;
	redirectUrl: string;
}
