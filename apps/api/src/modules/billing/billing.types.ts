export class BillingError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string
  ) {
    super(message);
    this.name = "BillingError";
  }
}

export interface WalletSnapshot {
  tier: "gratis" | "pro";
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
  freeExhaustedBehavior: "pause_ai" | "deterministic_only";
  currentPeriodEnd: string | null;
}

export interface CheckoutInput {
  productType: "subscription" | "topup";
  billingPeriod?: "monthly" | "yearly";
  packageCode?: string;
}

export interface CreateCheckoutResult {
  orderId: string;
  productType: "subscription" | "topup";
  basePriceUsd: number;
  creditUsdAmount: number;
  lockedAmountIdr: number;
  fxRateLocked: number;
  fxBufferPct: number;
  quoteExpiresAt: string;
  allowedPaymentChannels: string[] | null;
  snapToken: string;
  redirectUrl: string;
  midtransClientKey: string;
  midtransIsProduction: boolean;
}
