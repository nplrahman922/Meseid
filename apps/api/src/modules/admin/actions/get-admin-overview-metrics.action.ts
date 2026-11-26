import { Tx } from "../../../db/client";
import type {
  AdminOverviewAiStats,
  AdminOverviewChannelsStats,
  AdminOverviewHealthStats,
  AdminOverviewOwnerStats,
  AdminOverviewPeriodKey,
  AdminOverviewPeriodMeta,
  AdminOverviewRevenueStats,
} from "../admin-overview.types";

const PERIOD_LABELS: Record<AdminOverviewPeriodKey, string> = {
  today: "Hari Ini (WIB)",
  "7d": "7 Hari Terakhir",
  "30d": "30 Hari Terakhir",
  month: "Bulan Berjalan",
};

export function normalizeAdminOverviewPeriod(raw?: string): AdminOverviewPeriodKey {
  if (raw === "7d" || raw === "30d" || raw === "month" || raw === "today") {
    return raw;
  }
  return "today";
}

function resolvePeriodRange(period: AdminOverviewPeriodKey): AdminOverviewPeriodMeta {
  const now = new Date();
  const wibOffsetMs = 7 * 60 * 60 * 1000;
  const nowWib = new Date(now.getTime() + wibOffsetMs);
  const startOfTodayWib = new Date(
    Date.UTC(nowWib.getUTCFullYear(), nowWib.getUTCMonth(), nowWib.getUTCDate()) - wibOffsetMs
  );

  let from = startOfTodayWib;
  if (period === "7d") {
    from = new Date(startOfTodayWib.getTime() - 6 * 24 * 60 * 60 * 1000);
  } else if (period === "30d") {
    from = new Date(startOfTodayWib.getTime() - 29 * 24 * 60 * 60 * 1000);
  } else if (period === "month") {
    from = new Date(Date.UTC(nowWib.getUTCFullYear(), nowWib.getUTCMonth(), 1) - wibOffsetMs);
  }

  return {
    key: period,
    label: PERIOD_LABELS[period],
    fromIso: from.toISOString(),
    toIso: now.toISOString(),
  };
}

export interface AdminOverviewMetricsResult {
  period: AdminOverviewPeriodMeta;
  stats: AdminOverviewOwnerStats;
  channels: AdminOverviewChannelsStats;
  ai: AdminOverviewAiStats;
  revenue: AdminOverviewRevenueStats;
  health: AdminOverviewHealthStats;
  oracleMeta: {
    fxRateIdr: number;
    fxSource: string | null;
    lastFxSyncAt: string | null;
    aiModelsTotal: number;
    aiModelsEnabled: number;
    lastAiCatalogSyncAt: string | null;
  };
}

/**
 * Mengambil seluruh agregat metrik operasional Admin (metadata-only / zero-knowledge)
 * di dalam transaksi meseid_admin_ctx berdasarkan rentang periode aktif.
 */
export async function getAdminOverviewMetrics(
  tx: Tx,
  periodKey: AdminOverviewPeriodKey = "today"
): Promise<AdminOverviewMetricsResult> {
  const period = resolvePeriodRange(periodKey);
  const fromIso = period.fromIso;

  const [userCountRow] = await tx<{ count: string }[]>`SELECT count(*)::text AS count FROM users;`;

  const [ownerAgg] = await tx<any[]>`
    SELECT
      count(*)::int AS total_owners,
      count(*) FILTER (WHERE o.status = 'active')::int AS active_owners,
      count(*) FILTER (WHERE o.status = 'suspended')::int AS suspended_owners,
      count(*) FILTER (WHERE o.onboarding_completed = true)::int AS onboarding_completed_owners,
      count(*) FILTER (WHERE o.created_at >= ${fromIso}::timestamptz)::int AS new_owners_in_period,
      count(*) FILTER (
        WHERE COALESCE(p.name, 'free') <> 'pro' OR COALESCE(s.status, 'active') <> 'active'
      )::int AS free_owners,
      count(*) FILTER (
        WHERE p.name = 'pro' AND s.status = 'active' AND COALESCE(cw.pro_is_unlimited, false) = false
      )::int AS pro_saldo_owners,
      count(*) FILTER (
        WHERE p.name = 'pro' AND s.status = 'active' AND COALESCE(cw.pro_is_unlimited, false) = true
      )::int AS pro_unlimited_owners
    FROM owners o
    LEFT JOIN subscriptions s ON s.owner_id = o.id
    LEFT JOIN plans p ON p.id = s.plan_id
    LEFT JOIN credit_wallets cw ON cw.owner_id = o.id;
  `;

  const [channelAgg] = await tx<any[]>`
    SELECT
      count(*) FILTER (WHERE channel = 'whatsapp' AND status = 'connected')::int AS wa_connected,
      count(*) FILTER (WHERE channel = 'whatsapp' AND status <> 'connected')::int AS wa_disconnected,
      count(*) FILTER (WHERE channel = 'whatsapp')::int AS wa_total,
      count(*) FILTER (WHERE channel = 'telegram' AND status = 'connected')::int AS tg_connected,
      count(*) FILTER (WHERE channel = 'telegram' AND status <> 'connected')::int AS tg_disconnected,
      count(*) FILTER (WHERE channel = 'telegram')::int AS tg_total
    FROM channel_connections;
  `;

  const [fxRow] = await tx<{ rate: string; source: string; fetched_at: Date }[]>`
    SELECT rate::text, source, fetched_at
    FROM fx_rates
    WHERE base_currency = 'USD' AND quote_currency = 'IDR' AND is_valid = true
    ORDER BY fetched_at DESC
    LIMIT 1;
  `;
  const fxRateIdr = fxRow ? Number(fxRow.rate) : 16500;

  const [aiAgg] = await tx<any[]>`
    SELECT
      count(*)::int AS requests_count,
      count(*) FILTER (WHERE is_guardrail = false)::int AS chat_requests_count,
      count(*) FILTER (WHERE is_guardrail = true)::int AS guardrail_requests_count,
      count(*) FILTER (WHERE status <> 'ok')::int AS failed_requests_count,
      COALESCE(ROUND(AVG(latency_ms) FILTER (WHERE latency_ms > 0)), 0)::int AS avg_latency_ms,
      COALESCE(SUM(input_tokens), 0)::bigint::text AS input_tokens,
      COALESCE(SUM(output_tokens), 0)::bigint::text AS output_tokens,
      COALESCE(SUM(total_tokens), 0)::bigint::text AS total_tokens,
      COALESCE(SUM(provider_cost_usd), 0)::numeric(18,6)::text AS provider_cost_usd,
      COALESCE(SUM(billed_cost_usd), 0)::numeric(18,6)::text AS billed_cost_usd,
      COALESCE(SUM(cost_estimate), 0)::numeric(18,6)::text AS estimated_cost_usd
    FROM token_usage_logs
    WHERE created_at >= ${fromIso}::timestamptz;
  `;

  const topModelsRows = await tx<any[]>`
    SELECT
      model,
      count(*)::int AS requests_count,
      COALESCE(SUM(total_tokens), 0)::bigint::text AS total_tokens,
      COALESCE(SUM(provider_cost_usd), 0)::numeric(18,6)::text AS provider_cost_usd,
      COALESCE(SUM(billed_cost_usd), 0)::numeric(18,6)::text AS billed_cost_usd,
      COALESCE(ROUND(AVG(latency_ms) FILTER (WHERE latency_ms > 0)), 0)::int AS avg_latency_ms
    FROM token_usage_logs
    WHERE created_at >= ${fromIso}::timestamptz
    GROUP BY model
    ORDER BY count(*) DESC, SUM(total_tokens) DESC
    LIMIT 6;
  `;

  const trendFromIso =
    periodKey === "today"
      ? new Date(Date.now() - 6 * 24 * 60 * 60 * 1000).toISOString()
      : fromIso;

  const trendRows = await tx<any[]>`
    SELECT
      to_char(created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD') AS day_key,
      count(*)::int AS requests_count,
      COALESCE(SUM(total_tokens), 0)::bigint::text AS total_tokens,
      COALESCE(SUM(provider_cost_usd), 0)::numeric(18,6)::text AS provider_cost_usd,
      COALESCE(SUM(billed_cost_usd), 0)::numeric(18,6)::text AS billed_cost_usd
    FROM token_usage_logs
    WHERE created_at >= ${trendFromIso}::timestamptz
    GROUP BY 1
    ORDER BY 1 ASC;
  `;

  const [revAgg] = await tx<any[]>`
    SELECT
      count(*) FILTER (WHERE status IN ('settlement', 'capture'))::int AS paid_count,
      count(*) FILTER (WHERE status = 'pending')::int AS pending_count,
      count(*) FILTER (WHERE status IN ('deny', 'expire', 'cancel'))::int AS failed_count,
      COALESCE(SUM(gross_amount) FILTER (WHERE status IN ('settlement', 'capture')), 0)::numeric(18,2)::text AS gross_idr,
      COALESCE(SUM(gross_amount) FILTER (WHERE status IN ('settlement', 'capture') AND product_type = 'subscription'), 0)::numeric(18,2)::text AS sub_paid_idr,
      COALESCE(SUM(gross_amount) FILTER (WHERE status IN ('settlement', 'capture') AND product_type = 'topup'), 0)::numeric(18,2)::text AS topup_paid_idr
    FROM payment_history
    WHERE created_at >= ${fromIso}::timestamptz;
  `;

  const [alertAgg] = await tx<any[]>`
    SELECT
      count(*) FILTER (WHERE status = 'open')::int AS open_count,
      count(*) FILTER (WHERE status = 'open' AND severity = 'critical')::int AS critical_count,
      count(*) FILTER (WHERE status = 'open' AND severity = 'high')::int AS high_count
    FROM alerts;
  `;

  const openAlertRows = await tx<any[]>`
    SELECT id, severity, title, description, status, created_at
    FROM alerts
    WHERE status = 'open'
    ORDER BY
      CASE severity WHEN 'critical' THEN 1 WHEN 'high' THEN 2 WHEN 'medium' THEN 3 ELSE 4 END ASC,
      created_at DESC
    LIMIT 5;
  `;

  const healthRows = await tx<any[]>`
    SELECT component, level, error_count::int AS count, last_occurred_at
    FROM v_admin_system_health
    WHERE level IN ('error', 'fatal', 'warn')
    ORDER BY
      CASE level WHEN 'fatal' THEN 1 WHEN 'error' THEN 2 ELSE 3 END ASC,
      error_count DESC
    LIMIT 12;
  `;

  const [aiCatalogAgg] = await tx<any[]>`
    SELECT
      count(*)::int AS total_models,
      count(*) FILTER (WHERE enabled = true)::int AS enabled_models,
      MAX(updated_at) AS last_sync_at
    FROM ai_models;
  `;

  const providerCostUsd = Number(aiAgg?.provider_cost_usd || 0);
  const billedCostUsd = Number(aiAgg?.billed_cost_usd || 0);
  const estimatedCostUsd = Number(aiAgg?.estimated_cost_usd || 0);

  const errors24hTotal = healthRows
    .filter((r) => r.level === "error" || r.level === "fatal")
    .reduce((acc, r) => acc + Number(r.count || 0), 0);
  const warnings24hTotal = healthRows
    .filter((r) => r.level === "warn")
    .reduce((acc, r) => acc + Number(r.count || 0), 0);

  return {
    period,
    stats: {
      users: parseInt(userCountRow?.count || "0", 10),
      owners: Number(ownerAgg?.total_owners || 0),
      activeOwners: Number(ownerAgg?.active_owners || 0),
      suspendedOwners: Number(ownerAgg?.suspended_owners || 0),
      onboardingCompletedOwners: Number(ownerAgg?.onboarding_completed_owners || 0),
      freeOwners: Number(ownerAgg?.free_owners || 0),
      proSaldoOwners: Number(ownerAgg?.pro_saldo_owners || 0),
      proUnlimitedOwners: Number(ownerAgg?.pro_unlimited_owners || 0),
      newOwnersInPeriod: Number(ownerAgg?.new_owners_in_period || 0),
    },
    channels: {
      whatsappConnected: Number(channelAgg?.wa_connected || 0),
      whatsappDisconnected: Number(channelAgg?.wa_disconnected || 0),
      whatsappTotal: Number(channelAgg?.wa_total || 0),
      telegramConnected: Number(channelAgg?.tg_connected || 0),
      telegramDisconnected: Number(channelAgg?.tg_disconnected || 0),
      telegramTotal: Number(channelAgg?.tg_total || 0),
    },
    ai: {
      requestsCount: Number(aiAgg?.requests_count || 0),
      chatRequestsCount: Number(aiAgg?.chat_requests_count || 0),
      guardrailRequestsCount: Number(aiAgg?.guardrail_requests_count || 0),
      failedRequestsCount: Number(aiAgg?.failed_requests_count || 0),
      avgLatencyMs: Number(aiAgg?.avg_latency_ms || 0),
      inputTokens: Number(aiAgg?.input_tokens || 0),
      outputTokens: Number(aiAgg?.output_tokens || 0),
      totalTokens: Number(aiAgg?.total_tokens || 0),
      providerCostUsd,
      billedCostUsd,
      marginUsd: Number((billedCostUsd - providerCostUsd).toFixed(6)),
      estimatedCostUsd,
      fxRateIdr,
      topModels: topModelsRows.map((r) => ({
        model: String(r.model),
        requestsCount: Number(r.requests_count || 0),
        totalTokens: Number(r.total_tokens || 0),
        providerCostUsd: Number(r.provider_cost_usd || 0),
        billedCostUsd: Number(r.billed_cost_usd || 0),
        avgLatencyMs: Number(r.avg_latency_ms || 0),
      })),
      dailyTrend: trendRows.map((r) => ({
        date: String(r.day_key),
        requestsCount: Number(r.requests_count || 0),
        totalTokens: Number(r.total_tokens || 0),
        providerCostUsd: Number(r.provider_cost_usd || 0),
        billedCostUsd: Number(r.billed_cost_usd || 0),
      })),
    },
    revenue: {
      paidOrdersCount: Number(revAgg?.paid_count || 0),
      pendingOrdersCount: Number(revAgg?.pending_count || 0),
      failedOrdersCount: Number(revAgg?.failed_count || 0),
      grossIdr: Number(revAgg?.gross_idr || 0),
      subscriptionPaidIdr: Number(revAgg?.sub_paid_idr || 0),
      topupPaidIdr: Number(revAgg?.topup_paid_idr || 0),
      activeProSubscriptions:
        Number(ownerAgg?.pro_saldo_owners || 0) + Number(ownerAgg?.pro_unlimited_owners || 0),
    },
    health: {
      openAlertsCount: Number(alertAgg?.open_count || 0),
      criticalAlertsCount: Number(alertAgg?.critical_count || 0),
      highAlertsCount: Number(alertAgg?.high_count || 0),
      errors24hTotal,
      warnings24hTotal,
      errors24hByComponent: healthRows.map((r) => ({
        component: String(r.component),
        level: String(r.level),
        count: Number(r.count || 0),
        lastOccurredAt: r.last_occurred_at ? new Date(r.last_occurred_at).toISOString() : null,
      })),
      recentOpenAlerts: openAlertRows.map((a) => ({
        id: String(a.id),
        severity: a.severity,
        title: String(a.title),
        description: String(a.description),
        status: String(a.status),
        createdAt: new Date(a.created_at).toISOString(),
      })),
    },
    oracleMeta: {
      fxRateIdr,
      fxSource: fxRow?.source || null,
      lastFxSyncAt: fxRow?.fetched_at ? new Date(fxRow.fetched_at).toISOString() : null,
      aiModelsTotal: Number(aiCatalogAgg?.total_models || 0),
      aiModelsEnabled: Number(aiCatalogAgg?.enabled_models || 0),
      lastAiCatalogSyncAt: aiCatalogAgg?.last_sync_at
        ? new Date(aiCatalogAgg.last_sync_at).toISOString()
        : null,
    },
  };
}
