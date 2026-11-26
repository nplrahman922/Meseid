import type { Tx } from "../../../db/client";
import type { WalletSnapshot } from "../billing.types";

/**
 * Memanggil `fn_sync_wallet_lazy_rollover(p_owner_id)` agar reset mingguan Free (Senin 00:00),
 * rollover siklus $2.00 Pro (30 hari), dan status expired top-up selalu sinkron secara atomik.
 */
export async function syncWalletSnapshotAction(
  tx: Tx,
  ownerId: string
): Promise<WalletSnapshot> {
  const [row] = await tx<any[]>`
    SELECT * FROM fn_sync_wallet_lazy_rollover(${ownerId}::uuid);
  `;

  return {
    tier: row.tier === "pro" ? "pro" : "gratis",
    isPro: Boolean(row.is_pro),
    isProExpired: Boolean(row.is_pro_expired),
    proIsUnlimited: Boolean(row.pro_is_unlimited),
    includedBalanceUsd: Number(row.included_balance_usd || 0),
    includedAllowanceUsd: Number(row.included_allowance_usd || 2),
    includedResetsAt: row.included_resets_at ? new Date(row.included_resets_at).toISOString() : null,
    topupActiveUsd: Number(row.topup_active_usd || 0),
    topupFrozenUsd: Number(row.topup_frozen_usd || 0),
    totalProCreditUsd: Number(row.total_pro_credit_usd || 0),
    creditExhausted: Boolean(row.credit_exhausted),
    dailySpentUsd: Number(row.daily_spent_usd || 0),
    dailyResetsAt: row.daily_resets_at ? new Date(row.daily_resets_at).toISOString() : null,
    freePolicyCode: String(row.free_policy_code || "default_weekly_free"),
    freePromoLabel: row.free_promo_label || null,
    freePromoEndsAt: row.free_promo_ends_at ? new Date(row.free_promo_ends_at).toISOString() : null,
    freeIsUnlimited: Boolean(row.free_is_unlimited),
    freeDailyLimitUsd: Number(row.free_daily_limit_usd ?? 0.01),
    freeDailyRemainingUsd: Number(row.free_daily_remaining_usd ?? 0),
    freeWeeklyLimitUsd: Number(row.free_weekly_limit_usd ?? 0.035),
    freeWeeklySpentUsd: Number(row.free_weekly_spent_usd || 0),
    freeWeeklyRemainingUsd: Number(row.free_weekly_remaining_usd || 0),
    freeWeeklyResetsAt: row.free_weekly_resets_at ? new Date(row.free_weekly_resets_at).toISOString() : null,
    freeExhaustedBehavior: row.free_exhausted_behavior === "deterministic_only" ? "deterministic_only" : "pause_ai",
    currentPeriodEnd: row.current_period_end ? new Date(row.current_period_end).toISOString() : null,
  };
}
