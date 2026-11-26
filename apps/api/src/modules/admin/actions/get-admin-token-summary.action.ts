import { Tx } from "../../../db/client";
import {
  ALLOWED_TOKEN_FEATURES,
  type AdminLedgerReconciliation,
  type AdminTokenAnalyticsPeriodKey,
  type AdminTokenAnalyticsQuery,
  type AdminTokenBillingFilter,
  type AdminTokenDailyTrendPoint,
  type AdminTokenFeatureFilter,
  type AdminTokenFxMeta,
  type AdminTokenSummaryStats,
  type NormalizedTokenAnalyticsFilter,
} from "../admin-token-analytics.types";

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function formatWibDate(d: Date): string {
  const shifted = new Date(d.getTime() + WIB_OFFSET_MS);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const day = String(shifted.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function wibDateStartUtc(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0) - WIB_OFFSET_MS);
}

function wibDateEndUtc(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 23, 59, 59, 999) - WIB_OFFSET_MS);
}

export function normalizeTokenAnalyticsQuery(
  raw: AdminTokenAnalyticsQuery = {}
): NormalizedTokenAnalyticsFilter {
  const now = new Date();
  const todayWibStr = formatWibDate(now);
  const startOfTodayWib = wibDateStartUtc(todayWibStr);

  const feature: AdminTokenFeatureFilter = ALLOWED_TOKEN_FEATURES.includes(
    raw.feature as AdminTokenFeatureFilter
  )
    ? (raw.feature as AdminTokenFeatureFilter)
    : "all";

  const billingMode: AdminTokenBillingFilter =
    raw.billingMode === "pro_wallet" ||
    raw.billingMode === "pro_unlimited" ||
    raw.billingMode === "free"
      ? raw.billingMode
      : "all";

  let periodKey: AdminTokenAnalyticsPeriodKey = "30d";
  if (
    raw.period === "today" ||
    raw.period === "7d" ||
    raw.period === "30d" ||
    raw.period === "month" ||
    raw.period === "custom"
  ) {
    periodKey = raw.period;
  } else if (raw.days) {
    const parsedDays = parseInt(raw.days, 10);
    if (parsedDays === 1) periodKey = "today";
    else if (parsedDays === 7) periodKey = "7d";
    else periodKey = "30d";
  }

  if (periodKey === "custom" && raw.from && raw.to && DATE_RE.test(raw.from) && DATE_RE.test(raw.to)) {
    const fromDate = raw.from <= raw.to ? raw.from : raw.to;
    const toDate = raw.from <= raw.to ? raw.to : raw.from;
    const fromDt = wibDateStartUtc(fromDate);
    const toDt = wibDateEndUtc(toDate);
    return {
      periodKey: "custom",
      periodLabel: `${fromDate} s/d ${toDate} (WIB)`,
      fromIso: fromDt.toISOString(),
      toIso: toDt.toISOString(),
      fromDate,
      toDate,
      feature,
      billingMode,
    };
  }

  let fromDt = new Date(startOfTodayWib.getTime() - 29 * 24 * 60 * 60 * 1000);
  let periodLabel = "30 Hari Terakhir";

  if (periodKey === "today") {
    fromDt = startOfTodayWib;
    periodLabel = "Hari Ini (WIB)";
  } else if (periodKey === "7d") {
    fromDt = new Date(startOfTodayWib.getTime() - 6 * 24 * 60 * 60 * 1000);
    periodLabel = "7 Hari Terakhir";
  } else if (periodKey === "month") {
    const nowWib = new Date(now.getTime() + WIB_OFFSET_MS);
    fromDt = new Date(Date.UTC(nowWib.getUTCFullYear(), nowWib.getUTCMonth(), 1) - WIB_OFFSET_MS);
    periodLabel = "Bulan Berjalan";
  } else {
    periodKey = "30d";
  }

  return {
    periodKey,
    periodLabel,
    fromIso: fromDt.toISOString(),
    toIso: now.toISOString(),
    fromDate: formatWibDate(fromDt),
    toDate: todayWibStr,
    feature,
    billingMode,
  };
}

export interface AdminTokenSummaryActionResult {
  fx: AdminTokenFxMeta;
  summary: AdminTokenSummaryStats;
  reconciliation: AdminLedgerReconciliation;
  dailyTrend: AdminTokenDailyTrendPoint[];
}

export async function getAdminTokenSummaryAction(
  tx: Tx,
  filter: NormalizedTokenAnalyticsFilter
): Promise<AdminTokenSummaryActionResult> {
  const [fxRow] = await tx<{ rate: string; source: string; fetched_at: Date }[]>`
    SELECT rate::text, source, fetched_at
    FROM fx_rates
    WHERE base_currency = 'USD' AND quote_currency = 'IDR' AND is_valid = true
    ORDER BY fetched_at DESC
    LIMIT 1;
  `;

  const fx: AdminTokenFxMeta = {
    rateIdr: fxRow ? Number(fxRow.rate) : 16500,
    source: fxRow?.source || null,
    syncedAt: fxRow?.fetched_at ? new Date(fxRow.fetched_at).toISOString() : null,
  };

  const [agg] = await tx<any[]>`
    SELECT
      count(*)::int AS requests_count,
      count(*) FILTER (WHERE feature = 'chat' AND is_guardrail = false)::int AS chat_requests_count,
      count(*) FILTER (WHERE is_guardrail = true OR feature = 'guardrail')::int AS guardrail_requests_count,
      count(*) FILTER (WHERE status = 'ok')::int AS ok_count,
      count(*) FILTER (WHERE status = 'error')::int AS error_count,
      count(*) FILTER (WHERE status = 'timeout')::int AS timeout_count,
      COALESCE(SUM(input_tokens), 0)::bigint::text AS input_tokens,
      COALESCE(SUM(output_tokens), 0)::bigint::text AS output_tokens,
      COALESCE(SUM(total_tokens), 0)::bigint::text AS total_tokens,
      COALESCE(SUM(total_tokens) FILTER (WHERE provider_cost_usd = 0), 0)::bigint::text AS free_tokens,
      COALESCE(SUM(total_tokens) FILTER (WHERE provider_cost_usd > 0), 0)::bigint::text AS paid_tokens,
      COALESCE(SUM(provider_cost_usd), 0)::numeric(18,6)::text AS provider_cost_usd,
      COALESCE(SUM(billed_cost_usd), 0)::numeric(18,6)::text AS billed_cost_usd,
      COALESCE(SUM(cost_estimate), 0)::numeric(18,6)::text AS estimated_cost_usd,
      COALESCE(ROUND(AVG(latency_ms) FILTER (WHERE latency_ms > 0)), 0)::int AS avg_latency_ms,
      COALESCE(
        ROUND(PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY latency_ms) FILTER (WHERE latency_ms > 0)),
        0
      )::int AS p95_latency_ms
    FROM token_usage_logs
    WHERE created_at >= ${filter.fromIso}::timestamptz
      AND created_at <= ${filter.toIso}::timestamptz
      AND (${filter.feature === "all"} OR feature = ${filter.feature})
      AND (
        ${filter.billingMode === "all"}
        OR (${filter.billingMode === "pro_wallet"} AND billing_mode = 'pro_wallet')
        OR (${filter.billingMode === "pro_unlimited"} AND billing_mode = 'pro_unlimited')
        OR (${filter.billingMode === "free"} AND billing_mode LIKE 'free%')
      );
  `;

  const [ledgerAgg] = await tx<any[]>`
    SELECT
      COALESCE(SUM(ABS(amount_usd)) FILTER (WHERE entry_type = 'pro_usage_deduct'), 0)::numeric(18,6)::text AS pro_deducted_usd,
      COALESCE(SUM(provider_cost_usd) FILTER (WHERE entry_type = 'pro_unlimited_usage'), 0)::numeric(18,6)::text AS pro_unlimited_subsidy_usd,
      COALESCE(SUM(provider_cost_usd) FILTER (WHERE entry_type IN ('free_guardrail_usage', 'free_promo_guardrail_usage')), 0)::numeric(18,6)::text AS free_subsidy_usd,
      COALESCE(SUM(ABS(amount_usd)) FILTER (WHERE entry_type = 'overage_uncollected'), 0)::numeric(18,6)::text AS overage_uncollected_usd,
      COALESCE(SUM(amount_usd) FILTER (WHERE entry_type = 'admin_credit_grant' AND amount_usd > 0), 0)::numeric(18,6)::text AS admin_grant_usd
    FROM credit_ledger
    WHERE created_at >= ${filter.fromIso}::timestamptz
      AND created_at <= ${filter.toIso}::timestamptz;
  `;

  const trendFromIso =
    filter.periodKey === "today"
      ? new Date(Date.now() - 6 * 24 * 60 * 60 * 1000).toISOString()
      : filter.fromIso;

  const usageDaily = await tx<any[]>`
    SELECT
      to_char(created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD') AS day_key,
      count(*)::int AS requests_count,
      count(*) FILTER (WHERE status <> 'ok')::int AS error_count,
      COALESCE(SUM(input_tokens), 0)::bigint::text AS input_tokens,
      COALESCE(SUM(output_tokens), 0)::bigint::text AS output_tokens,
      COALESCE(SUM(total_tokens), 0)::bigint::text AS total_tokens,
      COALESCE(SUM(total_tokens) FILTER (WHERE provider_cost_usd = 0), 0)::bigint::text AS free_tokens,
      COALESCE(SUM(total_tokens) FILTER (WHERE provider_cost_usd > 0), 0)::bigint::text AS paid_tokens,
      COALESCE(SUM(provider_cost_usd), 0)::numeric(18,6)::text AS provider_cost_usd,
      COALESCE(SUM(billed_cost_usd), 0)::numeric(18,6)::text AS billed_cost_usd
    FROM token_usage_logs
    WHERE created_at >= ${trendFromIso}::timestamptz
      AND created_at <= ${filter.toIso}::timestamptz
      AND (${filter.feature === "all"} OR feature = ${filter.feature})
      AND (
        ${filter.billingMode === "all"}
        OR (${filter.billingMode === "pro_wallet"} AND billing_mode = 'pro_wallet')
        OR (${filter.billingMode === "pro_unlimited"} AND billing_mode = 'pro_unlimited')
        OR (${filter.billingMode === "free"} AND billing_mode LIKE 'free%')
      )
    GROUP BY 1
    ORDER BY 1 ASC;
  `;

  const ledgerDaily = await tx<any[]>`
    SELECT
      to_char(created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD') AS day_key,
      COALESCE(SUM(ABS(amount_usd)), 0)::numeric(18,6)::text AS wallet_deducted_usd
    FROM credit_ledger
    WHERE created_at >= ${trendFromIso}::timestamptz
      AND created_at <= ${filter.toIso}::timestamptz
      AND entry_type = 'pro_usage_deduct'
    GROUP BY 1;
  `;

  const ledgerByDay = new Map<string, number>(
    ledgerDaily.map((r) => [String(r.day_key), Number(r.wallet_deducted_usd || 0)])
  );

  const requestsCount = Number(agg?.requests_count || 0);
  const chatRequestsCount = Number(agg?.chat_requests_count || 0);
  const guardrailRequestsCount = Number(agg?.guardrail_requests_count || 0);
  const errorCount = Number(agg?.error_count || 0);
  const timeoutCount = Number(agg?.timeout_count || 0);
  const providerCostUsd = Number(agg?.provider_cost_usd || 0);
  const billedCostUsd = Number(agg?.billed_cost_usd || 0);

  const proUnlimitedSubsidyUsd = Number(ledgerAgg?.pro_unlimited_subsidy_usd || 0);
  const freeSubsidyUsd = Number(ledgerAgg?.free_subsidy_usd || 0);
  const overageUncollectedUsd = Number(ledgerAgg?.overage_uncollected_usd || 0);

  return {
    fx,
    summary: {
      requestsCount,
      chatRequestsCount,
      guardrailRequestsCount,
      otherRequestsCount: Math.max(0, requestsCount - chatRequestsCount - guardrailRequestsCount),
      okCount: Number(agg?.ok_count || 0),
      errorCount,
      timeoutCount,
      errorRatePct:
        requestsCount > 0 ? Number((((errorCount + timeoutCount) / requestsCount) * 100).toFixed(2)) : 0,
      inputTokens: Number(agg?.input_tokens || 0),
      outputTokens: Number(agg?.output_tokens || 0),
      totalTokens: Number(agg?.total_tokens || 0),
      freeTokens: Number(agg?.free_tokens || 0),
      paidTokens: Number(agg?.paid_tokens || 0),
      avgInputTokensPerReq:
        requestsCount > 0 ? Math.round(Number(agg?.input_tokens || 0) / requestsCount) : 0,
      avgOutputTokensPerReq:
        requestsCount > 0 ? Math.round(Number(agg?.output_tokens || 0) / requestsCount) : 0,
      providerCostUsd,
      billedCostUsd,
      marginUsd: Number((billedCostUsd - providerCostUsd).toFixed(6)),
      estimatedCostUsd: Number(agg?.estimated_cost_usd || 0),
      avgLatencyMs: Number(agg?.avg_latency_ms || 0),
      p95LatencyMs: Number(agg?.p95_latency_ms || 0),
    },
    reconciliation: {
      proDeductedUsd: Number(ledgerAgg?.pro_deducted_usd || 0),
      proUnlimitedSubsidyUsd,
      freeSubsidyUsd,
      overageUncollectedUsd,
      adminGrantUsd: Number(ledgerAgg?.admin_grant_usd || 0),
      totalSubsidyUsd: Number(
        (proUnlimitedSubsidyUsd + freeSubsidyUsd + overageUncollectedUsd).toFixed(6)
      ),
    },
    dailyTrend: usageDaily.map((r) => {
      const date = String(r.day_key);
      return {
        date,
        requestsCount: Number(r.requests_count || 0),
        errorCount: Number(r.error_count || 0),
        inputTokens: Number(r.input_tokens || 0),
        outputTokens: Number(r.output_tokens || 0),
        totalTokens: Number(r.total_tokens || 0),
        providerCostUsd: Number(r.provider_cost_usd || 0),
        billedCostUsd: Number(r.billed_cost_usd || 0),
        walletDeductedUsd: ledgerByDay.get(date) || 0,
      };
    }),
  };
}
