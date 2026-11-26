export interface FxQuoteResult {
  baseCurrency: "USD";
  quoteCurrency: "IDR";
  rawRateIdr: number;
  fxBufferPct: number;
  appliedRateIdr: number;
  roundingStepIdr: number;
  source: string;
  fetchedAt: string;
}

export interface FxSyncOutcome {
  success: boolean;
  rate: number;
  source: string;
  anomalyRejected?: boolean;
  error?: string;
}

export type FxFetchFn = (url: string, init?: RequestInit) => Promise<Response>;
