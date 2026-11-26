import { Tx } from "../../../db/client";
import type {
  AdminFeatureBreakdownRow,
  AdminModelTelemetryRow,
  NormalizedTokenAnalyticsFilter,
} from "../admin-token-analytics.types";

export interface AdminModelTelemetryResult {
  models: AdminModelTelemetryRow[];
  byFeature: AdminFeatureBreakdownRow[];
}

export async function listAdminModelTelemetryAction(
  tx: Tx,
  filter: NormalizedTokenAnalyticsFilter
): Promise<AdminModelTelemetryResult> {
  const modelRows = await tx<any[]>`
    SELECT
      model,
      feature,
      BOOL_OR(is_guardrail) AS is_guardrail,
      count(*)::int AS requests_count,
      count(*) FILTER (WHERE status = 'ok')::int AS ok_count,
      count(*) FILTER (WHERE status = 'error')::int AS error_count,
      count(*) FILTER (WHERE status = 'timeout')::int AS timeout_count,
      COALESCE(SUM(input_tokens), 0)::bigint::text AS input_tokens,
      COALESCE(SUM(output_tokens), 0)::bigint::text AS output_tokens,
      COALESCE(SUM(total_tokens), 0)::bigint::text AS total_tokens,
      COALESCE(SUM(provider_cost_usd), 0)::numeric(18,6)::text AS provider_cost_usd,
      COALESCE(SUM(billed_cost_usd), 0)::numeric(18,6)::text AS billed_cost_usd,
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
      )
    GROUP BY model, feature
    ORDER BY SUM(billed_cost_usd) DESC, SUM(total_tokens) DESC, count(*) DESC
    LIMIT 40;
  `;

  const featureRows = await tx<any[]>`
    SELECT
      feature,
      count(*)::int AS requests_count,
      count(*) FILTER (WHERE status <> 'ok')::int AS failed_count,
      COALESCE(SUM(total_tokens), 0)::bigint::text AS total_tokens,
      COALESCE(SUM(provider_cost_usd), 0)::numeric(18,6)::text AS provider_cost_usd,
      COALESCE(SUM(billed_cost_usd), 0)::numeric(18,6)::text AS billed_cost_usd,
      COALESCE(ROUND(AVG(latency_ms) FILTER (WHERE latency_ms > 0)), 0)::int AS avg_latency_ms
    FROM token_usage_logs
    WHERE created_at >= ${filter.fromIso}::timestamptz
      AND created_at <= ${filter.toIso}::timestamptz
      AND (${filter.feature === "all"} OR feature = ${filter.feature})
      AND (
        ${filter.billingMode === "all"}
        OR (${filter.billingMode === "pro_wallet"} AND billing_mode = 'pro_wallet')
        OR (${filter.billingMode === "pro_unlimited"} AND billing_mode = 'pro_unlimited')
        OR (${filter.billingMode === "free"} AND billing_mode LIKE 'free%')
      )
    GROUP BY feature
    ORDER BY SUM(billed_cost_usd) DESC, count(*) DESC;
  `;

  const totalRequests = modelRows.reduce((sum, r) => sum + Number(r.requests_count || 0), 0);
  const totalProviderCost = featureRows.reduce((sum, r) => sum + Number(r.provider_cost_usd || 0), 0);

  const models: AdminModelTelemetryRow[] = modelRows.map((r) => {
    const reqs = Number(r.requests_count || 0);
    const errCnt = Number(r.error_count || 0);
    const toCnt = Number(r.timeout_count || 0);
    const prov = Number(r.provider_cost_usd || 0);
    const billed = Number(r.billed_cost_usd || 0);

    return {
      model: String(r.model),
      feature: String(r.feature),
      isGuardrail: Boolean(r.is_guardrail),
      requestsCount: reqs,
      okCount: Number(r.ok_count || 0),
      errorCount: errCnt,
      timeoutCount: toCnt,
      errorRatePct: reqs > 0 ? Number((((errCnt + toCnt) / reqs) * 100).toFixed(2)) : 0,
      trafficSharePct: totalRequests > 0 ? Number(((reqs / totalRequests) * 100).toFixed(1)) : 0,
      inputTokens: Number(r.input_tokens || 0),
      outputTokens: Number(r.output_tokens || 0),
      totalTokens: Number(r.total_tokens || 0),
      providerCostUsd: prov,
      billedCostUsd: billed,
      marginUsd: Number((billed - prov).toFixed(6)),
      avgLatencyMs: Number(r.avg_latency_ms || 0),
      p95LatencyMs: Number(r.p95_latency_ms || 0),
    };
  });

  const byFeature: AdminFeatureBreakdownRow[] = featureRows.map((r) => {
    const reqs = Number(r.requests_count || 0);
    const failed = Number(r.failed_count || 0);
    const prov = Number(r.provider_cost_usd || 0);
    const billed = Number(r.billed_cost_usd || 0);

    return {
      feature: String(r.feature),
      requestsCount: reqs,
      totalTokens: Number(r.total_tokens || 0),
      providerCostUsd: prov,
      billedCostUsd: billed,
      costSharePct:
        totalProviderCost > 0 ? Number(((prov / totalProviderCost) * 100).toFixed(1)) : 0,
      avgLatencyMs: Number(r.avg_latency_ms || 0),
      errorRatePct: reqs > 0 ? Number(((failed / reqs) * 100).toFixed(2)) : 0,
    };
  });

  return { models, byFeature };
}
