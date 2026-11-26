import { Tx } from "../../../db/client";
import type {
  AdminOwnerListItem,
  AdminOwnerPlanFilter,
  AdminOwnerPlanTier,
  AdminOwnerSortKey,
  AdminOwnerStatusFilter,
  ListAdminOwnersQuery,
  ListAdminOwnersResult,
} from "../admin-owners.types";

function resolvePlanTier(planName: string | null, subStatus: string | null, proUnlimited: boolean): AdminOwnerPlanTier {
  if (planName === "pro" && subStatus === "active") {
    return proUnlimited ? "pro_unlimited" : "pro_saldo";
  }
  return "free";
}

export function normalizeListOwnersQuery(raw: Record<string, string | undefined>): Required<ListAdminOwnersQuery> {
  const search = (raw.search || "").trim().slice(0, 100);
  const status: AdminOwnerStatusFilter =
    raw.status === "active" || raw.status === "suspended" ? raw.status : "all";
  const plan: AdminOwnerPlanFilter =
    raw.plan === "free" || raw.plan === "pro_saldo" || raw.plan === "pro_unlimited"
      ? raw.plan
      : "all";
  const sort: AdminOwnerSortKey =
    raw.sort === "usage_30d" || raw.sort === "credit_desc" ? raw.sort : "newest";
  const page = Math.max(1, parseInt(raw.page || "1", 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(raw.limit || "20", 10) || 20));

  return { search, status, plan, sort, page, limit };
}

/**
 * Mengambil direktori tenant owner (metadata-only) beserta ringkasan paket, kanal, saldo kredit,
 * dan pemakaian AI 30 hari terakhir dengan paginasi, pencarian, dan filter server-side.
 */
export async function listAdminOwnersAction(
  tx: Tx,
  query: Required<ListAdminOwnersQuery>
): Promise<ListAdminOwnersResult> {
  const [fxRow] = await tx<{ rate: string }[]>`
    SELECT rate::text FROM fx_rates
    WHERE base_currency = 'USD' AND quote_currency = 'IDR' AND is_valid = true
    ORDER BY fetched_at DESC
    LIMIT 1;
  `;
  const fxRateIdr = fxRow ? Number(fxRow.rate) : 16500;

  const [summaryRow] = await tx<any[]>`
    SELECT
      count(*)::int AS total_owners,
      count(*) FILTER (WHERE o.status = 'active')::int AS active_owners,
      count(*) FILTER (WHERE o.status = 'suspended')::int AS suspended_owners,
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

  const searchPattern = query.search ? `%${query.search}%` : "";
  const offset = (query.page - 1) * query.limit;

  const rows = await tx<any[]>`
    WITH base AS (
      SELECT
        o.id AS owner_id,
        o.user_id,
        u.email,
        o.business_name,
        o.business_type,
        o.timezone,
        o.status,
        o.suspended_reason,
        COALESCE(o.onboarding_completed, false) AS onboarding_completed,
        COALESCE(p.name, 'free') AS plan_name,
        COALESCE(s.status, 'active') AS subscription_status,
        s.current_period_end,
        COALESCE(cw.pro_is_unlimited, false) AS pro_is_unlimited,
        COALESCE(cw.included_balance_usd, 0)::numeric(18,6) AS included_balance_usd,
        COALESCE(lots.topup_balance_usd, 0)::numeric(18,6) AS topup_balance_usd,
        (COALESCE(cw.included_balance_usd, 0) + COALESCE(lots.topup_balance_usd, 0))::numeric(18,6) AS total_credit_usd,
        COALESCE(ch.wa_connected, 0)::int AS wa_connected,
        COALESCE(ch.wa_total, 0)::int AS wa_total,
        COALESCE(ch.tg_connected, 0)::int AS tg_connected,
        COALESCE(ch.tg_total, 0)::int AS tg_total,
        COALESCE(gc.status, 'disconnected') AS google_status,
        COALESCE(ai30.req_count, 0)::int AS ai_requests_30d,
        COALESCE(ai30.tokens_sum, 0)::bigint AS ai_tokens_30d,
        o.created_at,
        CASE
          WHEN p.name = 'pro' AND s.status = 'active' AND COALESCE(cw.pro_is_unlimited, false) = true THEN 'pro_unlimited'
          WHEN p.name = 'pro' AND s.status = 'active' THEN 'pro_saldo'
          ELSE 'free'
        END AS plan_tier
      FROM owners o
      JOIN users u ON u.id = o.user_id
      LEFT JOIN subscriptions s ON s.owner_id = o.id
      LEFT JOIN plans p ON p.id = s.plan_id
      LEFT JOIN credit_wallets cw ON cw.owner_id = o.id
      LEFT JOIN (
        SELECT owner_id, SUM(remaining_usd) AS topup_balance_usd
        FROM credit_topup_lots
        WHERE status = 'active' AND (expires_at IS NULL OR expires_at > now())
        GROUP BY owner_id
      ) lots ON lots.owner_id = o.id
      LEFT JOIN (
        SELECT
          owner_id,
          count(*) FILTER (WHERE channel = 'whatsapp' AND status = 'connected') AS wa_connected,
          count(*) FILTER (WHERE channel = 'whatsapp') AS wa_total,
          count(*) FILTER (WHERE channel = 'telegram' AND status = 'connected') AS tg_connected,
          count(*) FILTER (WHERE channel = 'telegram') AS tg_total
        FROM channel_connections
        GROUP BY owner_id
      ) ch ON ch.owner_id = o.id
      LEFT JOIN google_connections gc ON gc.owner_id = o.id
      LEFT JOIN (
        SELECT owner_id, count(*) AS req_count, COALESCE(SUM(total_tokens), 0) AS tokens_sum
        FROM token_usage_logs
        WHERE created_at >= now() - interval '30 days'
        GROUP BY owner_id
      ) ai30 ON ai30.owner_id = o.id
    ),
    filtered AS (
      SELECT *
      FROM base
      WHERE (${query.search === ""} OR business_name ILIKE ${searchPattern} OR email ILIKE ${searchPattern} OR owner_id::text ILIKE ${searchPattern})
        AND (${query.status === "all"} OR status = ${query.status})
        AND (${query.plan === "all"} OR plan_tier = ${query.plan})
    )
    SELECT *, count(*) OVER()::int AS total_filtered
    FROM filtered
    ORDER BY
      CASE WHEN ${query.sort === "usage_30d"} THEN ai_requests_30d END DESC NULLS LAST,
      CASE WHEN ${query.sort === "credit_desc"} THEN total_credit_usd END DESC NULLS LAST,
      created_at DESC
    LIMIT ${query.limit}
    OFFSET ${offset};
  `;

  const total = rows.length > 0 ? Number(rows[0].total_filtered || 0) : 0;
  const totalPages = Math.max(1, Math.ceil(total / query.limit));

  const items: AdminOwnerListItem[] = rows.map((r) => ({
    ownerId: String(r.owner_id),
    userId: String(r.user_id),
    email: String(r.email),
    businessName: String(r.business_name),
    businessType: String(r.business_type),
    timezone: String(r.timezone),
    status: String(r.status),
    suspendedReason: r.suspended_reason ? String(r.suspended_reason) : null,
    onboardingCompleted: Boolean(r.onboarding_completed),
    planTier: resolvePlanTier(r.plan_name, r.subscription_status, Boolean(r.pro_is_unlimited)),
    planName: String(r.plan_name),
    subscriptionStatus: String(r.subscription_status),
    subscriptionEndsAt: r.current_period_end ? new Date(r.current_period_end).toISOString() : null,
    proIsUnlimited: Boolean(r.pro_is_unlimited),
    whatsappConnected: Number(r.wa_connected || 0),
    whatsappTotal: Number(r.wa_total || 0),
    telegramConnected: Number(r.tg_connected || 0),
    telegramTotal: Number(r.tg_total || 0),
    googleStatus: (r.google_status || "disconnected") as AdminOwnerListItem["googleStatus"],
    includedBalanceUsd: Number(r.included_balance_usd || 0),
    topupBalanceUsd: Number(r.topup_balance_usd || 0),
    totalCreditUsd: Number(r.total_credit_usd || 0),
    aiRequests30d: Number(r.ai_requests_30d || 0),
    aiTokens30d: Number(r.ai_tokens_30d || 0),
    createdAt: new Date(r.created_at).toISOString(),
  }));

  return {
    items,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages,
    },
    summary: {
      totalOwners: Number(summaryRow?.total_owners || 0),
      activeOwners: Number(summaryRow?.active_owners || 0),
      suspendedOwners: Number(summaryRow?.suspended_owners || 0),
      freeOwners: Number(summaryRow?.free_owners || 0),
      proSaldoOwners: Number(summaryRow?.pro_saldo_owners || 0),
      proUnlimitedOwners: Number(summaryRow?.pro_unlimited_owners || 0),
    },
    fxRateIdr,
  };
}
