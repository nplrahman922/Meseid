import { Tx } from "../../../db/client";
import type {
  AdminTopTokenOwnerRow,
  NormalizedTokenAnalyticsFilter,
} from "../admin-token-analytics.types";

export async function listAdminTopTokenOwnersAction(
  tx: Tx,
  filter: NormalizedTokenAnalyticsFilter,
  limit = 15
): Promise<AdminTopTokenOwnerRow[]> {
  const safeLimit = Math.max(1, Math.min(50, limit));

  const rows = await tx<any[]>`
    WITH usage_by_owner AS (
      SELECT
        owner_id,
        count(*)::int AS requests_count,
        count(*) FILTER (WHERE status <> 'ok')::int AS error_count,
        COALESCE(SUM(input_tokens), 0)::bigint AS input_tokens,
        COALESCE(SUM(output_tokens), 0)::bigint AS output_tokens,
        COALESCE(SUM(total_tokens), 0)::bigint AS total_tokens,
        COALESCE(SUM(provider_cost_usd), 0)::numeric(18,6) AS provider_cost_usd,
        COALESCE(SUM(billed_cost_usd), 0)::numeric(18,6) AS billed_cost_usd,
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
      GROUP BY owner_id
    ),
    topup_by_owner AS (
      SELECT
        owner_id,
        COALESCE(SUM(remaining_usd), 0)::numeric(18,6) AS topup_balance_usd
      FROM credit_topup_lots
      WHERE status = 'active'
        AND remaining_usd > 0
        AND (expires_at IS NULL OR expires_at > NOW())
      GROUP BY owner_id
    )
    SELECT
      o.id AS owner_id,
      o.business_name,
      u.email,
      o.status,
      CASE
        WHEN p.name = 'pro' AND s.status = 'active' AND COALESCE(cw.pro_is_unlimited, false) = true
          THEN 'pro_unlimited'
        WHEN p.name = 'pro' AND s.status = 'active'
          THEN 'pro_saldo'
        ELSE 'free'
      END AS plan_tier,
      ubo.requests_count,
      ubo.error_count,
      ubo.input_tokens::text AS input_tokens,
      ubo.output_tokens::text AS output_tokens,
      ubo.total_tokens::text AS total_tokens,
      ubo.provider_cost_usd::text AS provider_cost_usd,
      ubo.billed_cost_usd::text AS billed_cost_usd,
      ubo.avg_latency_ms,
      (COALESCE(cw.included_balance_usd, 0) + COALESCE(tbo.topup_balance_usd, 0))::numeric(18,6)::text AS total_credit_usd
    FROM usage_by_owner ubo
    JOIN owners o ON o.id = ubo.owner_id
    JOIN users u ON u.id = o.user_id
    LEFT JOIN subscriptions s ON s.owner_id = o.id
    LEFT JOIN plans p ON p.id = s.plan_id
    LEFT JOIN credit_wallets cw ON cw.owner_id = o.id
    LEFT JOIN topup_by_owner tbo ON tbo.owner_id = o.id
    ORDER BY ubo.provider_cost_usd DESC, ubo.total_tokens DESC
    LIMIT ${safeLimit};
  `;

  return rows.map((r) => {
    const prov = Number(r.provider_cost_usd || 0);
    const billed = Number(r.billed_cost_usd || 0);
    return {
      ownerId: String(r.owner_id),
      businessName: String(r.business_name),
      email: String(r.email),
      status: String(r.status),
      planTier: r.plan_tier as "free" | "pro_saldo" | "pro_unlimited",
      requestsCount: Number(r.requests_count || 0),
      errorCount: Number(r.error_count || 0),
      inputTokens: Number(r.input_tokens || 0),
      outputTokens: Number(r.output_tokens || 0),
      totalTokens: Number(r.total_tokens || 0),
      providerCostUsd: prov,
      billedCostUsd: billed,
      marginUsd: Number((billed - prov).toFixed(6)),
      totalCreditUsd: Number(r.total_credit_usd || 0),
      avgLatencyMs: Number(r.avg_latency_ms || 0),
    };
  });
}
