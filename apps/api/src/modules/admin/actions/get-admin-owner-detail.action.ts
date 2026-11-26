import { Tx } from "../../../db/client";
import type { AdminOwnerDetailPayload, AdminOwnerPlanTier } from "../admin-owners.types";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(val: string): boolean {
  return UUID_REGEX.test(val);
}

/**
 * Mengambil rincian metadata lengkap untuk 1 tenant owner (Zero-Knowledge / Metadata-Only)
 * mencakup profil usaha, status kanal & Google, saldo kredit AI + lot aktif, telemetri 30 hari,
 * serta 10 transaksi pembayaran Midtrans terakhir.
 */
export async function getAdminOwnerDetailAction(
  tx: Tx,
  ownerId: string
): Promise<AdminOwnerDetailPayload | null> {
  if (!isValidUuid(ownerId)) {
    return null;
  }

  const [row] = await tx<any[]>`
    SELECT
      o.id AS owner_id,
      o.user_id,
      u.email,
      u.status AS user_status,
      o.business_name,
      o.business_type,
      o.timezone,
      o.status,
      o.suspended_reason,
      COALESCE(o.onboarding_completed, false) AS onboarding_completed,
      o.created_at,
      o.updated_at,
      COALESCE(p.name, 'free') AS plan_name,
      COALESCE(s.status, 'active') AS subscription_status,
      s.current_period_start,
      s.current_period_end,
      COALESCE(s.cancel_at_period_end, false) AS cancel_at_period_end,
      COALESCE(cw.included_balance_usd, 0)::numeric(18,6)::text AS included_balance_usd,
      COALESCE(cw.included_allowance_usd, 0)::numeric(18,6)::text AS included_allowance_usd,
      cw.included_resets_at,
      COALESCE(cw.pro_is_unlimited, false) AS pro_is_unlimited,
      COALESCE(cw.daily_spent_usd, 0)::numeric(18,6)::text AS daily_spent_usd,
      COALESCE(cw.free_weekly_spent_usd, 0)::numeric(18,6)::text AS free_weekly_spent_usd
    FROM owners o
    JOIN users u ON u.id = o.user_id
    LEFT JOIN subscriptions s ON s.owner_id = o.id
    LEFT JOIN plans p ON p.id = s.plan_id
    LEFT JOIN credit_wallets cw ON cw.owner_id = o.id
    WHERE o.id = ${ownerId}::uuid
    LIMIT 1;
  `;

  if (!row) {
    return null;
  }

  const [fxRow] = await tx<{ rate: string }[]>`
    SELECT rate::text FROM fx_rates
    WHERE base_currency = 'USD' AND quote_currency = 'IDR' AND is_valid = true
    ORDER BY fetched_at DESC
    LIMIT 1;
  `;
  const fxRateIdr = fxRow ? Number(fxRow.rate) : 16500;

  const lotRows = await tx<any[]>`
    SELECT id, source, package_code, purchased_usd::text, remaining_usd::text, expires_at, status, created_at
    FROM credit_topup_lots
    WHERE owner_id = ${ownerId}::uuid
      AND status = 'active'
      AND (expires_at IS NULL OR expires_at > now())
    ORDER BY expires_at ASC NULLS LAST, created_at ASC
    LIMIT 20;
  `;

  const channelRows = await tx<any[]>`
    SELECT id, channel, status
    FROM channel_connections
    WHERE owner_id = ${ownerId}::uuid
    ORDER BY channel ASC, id ASC;
  `;

  const [googleRow] = await tx<any[]>`
    SELECT status, scopes, updated_at
    FROM google_connections
    WHERE owner_id = ${ownerId}::uuid
    LIMIT 1;
  `;

  const [usage30Row] = await tx<any[]>`
    SELECT
      count(*)::int AS requests_count,
      COALESCE(SUM(total_tokens), 0)::bigint::text AS total_tokens,
      COALESCE(SUM(provider_cost_usd), 0)::numeric(18,6)::text AS provider_cost_usd,
      COALESCE(SUM(billed_cost_usd), 0)::numeric(18,6)::text AS billed_cost_usd,
      COALESCE(ROUND(AVG(latency_ms) FILTER (WHERE latency_ms > 0)), 0)::int AS avg_latency_ms
    FROM token_usage_logs
    WHERE owner_id = ${ownerId}::uuid
      AND created_at >= now() - interval '30 days';
  `;

  const paymentRows = await tx<any[]>`
    SELECT id, order_id, product_type, gross_amount::text, status, created_at
    FROM payment_history
    WHERE owner_id = ${ownerId}::uuid
    ORDER BY created_at DESC
    LIMIT 10;
  `;

  const includedBalanceUsd = Number(row.included_balance_usd || 0);
  const topupBalanceUsd = lotRows.reduce((sum, l) => sum + Number(l.remaining_usd || 0), 0);
  const proIsUnlimited = Boolean(row.pro_is_unlimited);
  const planTier: AdminOwnerPlanTier =
    row.plan_name === "pro" && row.subscription_status === "active"
      ? proIsUnlimited
        ? "pro_unlimited"
        : "pro_saldo"
      : "free";

  const scopes: string[] = Array.isArray(googleRow?.scopes) ? googleRow.scopes : [];
  const hasCalendarScope = scopes.some((s) => s.toLowerCase().includes("calendar"));
  const hasDriveScope = scopes.some((s) => s.toLowerCase().includes("drive"));

  return {
    owner: {
      ownerId: String(row.owner_id),
      userId: String(row.user_id),
      email: String(row.email),
      userStatus: String(row.user_status),
      businessName: String(row.business_name),
      businessType: String(row.business_type),
      timezone: String(row.timezone),
      status: String(row.status),
      suspendedReason: row.suspended_reason ? String(row.suspended_reason) : null,
      onboardingCompleted: Boolean(row.onboarding_completed),
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
    },
    subscription: {
      planTier,
      planName: String(row.plan_name),
      status: String(row.subscription_status),
      currentPeriodStart: row.current_period_start
        ? new Date(row.current_period_start).toISOString()
        : null,
      currentPeriodEnd: row.current_period_end
        ? new Date(row.current_period_end).toISOString()
        : null,
      cancelAtPeriodEnd: Boolean(row.cancel_at_period_end),
      proIsUnlimited,
    },
    wallet: {
      includedBalanceUsd,
      includedAllowanceUsd: Number(row.included_allowance_usd || 0),
      includedResetsAt: row.included_resets_at ? new Date(row.included_resets_at).toISOString() : null,
      topupBalanceUsd: Number(topupBalanceUsd.toFixed(6)),
      totalCreditUsd: Number((includedBalanceUsd + topupBalanceUsd).toFixed(6)),
      dailySpentUsd: Number(row.daily_spent_usd || 0),
      freeWeeklySpentUsd: Number(row.free_weekly_spent_usd || 0),
      fxRateIdr,
      activeLots: lotRows.map((l) => ({
        id: String(l.id),
        source: String(l.source),
        packageCode: l.package_code ? String(l.package_code) : null,
        purchasedUsd: Number(l.purchased_usd || 0),
        remainingUsd: Number(l.remaining_usd || 0),
        expiresAt: l.expires_at ? new Date(l.expires_at).toISOString() : null,
        status: String(l.status),
        createdAt: new Date(l.created_at).toISOString(),
      })),
    },
    channels: channelRows.map((c) => ({
      id: String(c.id),
      channel: String(c.channel),
      status: String(c.status),
    })),
    google: {
      status: (googleRow?.status || "disconnected") as AdminOwnerDetailPayload["google"]["status"],
      hasCalendarScope,
      hasDriveScope,
      updatedAt: googleRow?.updated_at ? new Date(googleRow.updated_at).toISOString() : null,
    },
    usage30d: {
      requestsCount: Number(usage30Row?.requests_count || 0),
      totalTokens: Number(usage30Row?.total_tokens || 0),
      providerCostUsd: Number(usage30Row?.provider_cost_usd || 0),
      billedCostUsd: Number(usage30Row?.billed_cost_usd || 0),
      avgLatencyMs: Number(usage30Row?.avg_latency_ms || 0),
    },
    recentPayments: paymentRows.map((p) => ({
      id: String(p.id),
      orderId: String(p.order_id),
      productType: String(p.product_type),
      grossAmount: Number(p.gross_amount || 0),
      status: String(p.status),
      createdAt: new Date(p.created_at).toISOString(),
    })),
  };
}
