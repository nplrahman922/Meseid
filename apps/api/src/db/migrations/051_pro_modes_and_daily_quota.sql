-- Migration: 051_pro_modes_and_daily_quota.sql
-- Description: Dual Pro mode (pro_saldo vs pro_unlimited for Admin VIP), daily usage/quota tracking, and clean customer-facing ledger text.

-- 1. Columns for Daily Quota on free_quota_policies & Pro Unlimited / Daily Spent on credit_wallets
ALTER TABLE free_quota_policies
  ADD COLUMN IF NOT EXISTS daily_credit_usd numeric(18,6) NOT NULL DEFAULT 0.010000 CHECK (daily_credit_usd >= 0);

UPDATE free_quota_policies
SET daily_credit_usd = 0.010000,
    updated_at = now()
WHERE policy_code = 'default_weekly_free' AND daily_credit_usd IS NULL;

ALTER TABLE credit_wallets
  ADD COLUMN IF NOT EXISTS pro_is_unlimited boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS daily_spent_usd numeric(18,6) NOT NULL DEFAULT 0.000000 CHECK (daily_spent_usd >= 0),
  ADD COLUMN IF NOT EXISTS daily_resets_at timestamptz;

-- 2. Extend credit_ledger entry_type to include pro_unlimited_usage
DO $$
DECLARE
  v_chk text;
BEGIN
  SELECT c.conname INTO v_chk
  FROM pg_constraint c
  JOIN pg_class t ON t.oid = c.conrelid
  WHERE t.relname = 'credit_ledger'
    AND c.contype = 'c'
    AND pg_get_constraintdef(c.oid) LIKE '%entry_type%'
  LIMIT 1;
  IF v_chk IS NOT NULL THEN
    EXECUTE format('ALTER TABLE credit_ledger DROP CONSTRAINT %I', v_chk);
  END IF;
  ALTER TABLE credit_ledger
    ADD CONSTRAINT credit_ledger_entry_type_check CHECK (
      entry_type IN (
        'pro_included_cycle_grant',
        'pro_topup_purchase',
        'pro_usage_deduct',
        'pro_unlimited_usage',
        'free_guardrail_usage',
        'free_promo_guardrail_usage',
        'admin_credit_grant',
        'admin_credit_adjust',
        'topup_expired',
        'overage_uncollected'
      )
    );
END;
$$;

-- 3. Helper: Next Local Midnight (00:00 in owner's timezone)
CREATE OR REPLACE FUNCTION fn_next_day_midnight(p_now timestamptz, p_tz text)
RETURNS timestamptz
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_tz text := COALESCE(NULLIF(p_tz, ''), 'Asia/Jakarta');
  v_local timestamp;
  v_next_local timestamp;
BEGIN
  v_local := p_now AT TIME ZONE v_tz;
  v_next_local := date_trunc('day', v_local) + interval '1 day';
  RETURN v_next_local AT TIME ZONE v_tz;
END;
$$;

-- 4. Update fn_resolve_active_free_policy to return daily_credit_usd
DROP FUNCTION IF EXISTS fn_resolve_active_free_policy(uuid);
CREATE FUNCTION fn_resolve_active_free_policy(p_owner_id uuid)
RETURNS TABLE (
  policy_id uuid,
  policy_code text,
  display_name text,
  promo_label text,
  daily_credit_usd numeric(18,6),
  weekly_credit_usd numeric(18,6),
  exhausted_behavior text,
  is_unlimited boolean,
  promo_ends_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  RETURN QUERY
  SELECT
    fqp.id, fqp.policy_code, fqp.display_name, fqp.promo_label,
    fqp.daily_credit_usd, fqp.weekly_credit_usd, fqp.exhausted_behavior,
    fqp.is_unlimited, fqp.promo_ends_at
  FROM free_quota_policies fqp
  WHERE fqp.is_active = true
    AND (fqp.owner_id IS NULL OR fqp.owner_id = p_owner_id)
    AND (fqp.promo_starts_at IS NULL OR fqp.promo_starts_at <= now())
    AND (fqp.promo_ends_at IS NULL OR fqp.promo_ends_at > now())
  ORDER BY
    CASE WHEN fqp.scope_type = 'owner' THEN 0 ELSE 1 END ASC,
    CASE WHEN fqp.is_unlimited THEN 0 ELSE 1 END ASC,
    fqp.priority DESC,
    fqp.updated_at DESC
  LIMIT 1;
END;
$$;

-- 5. Update fn_sync_wallet_lazy_rollover (adds Pro Unlimited + Daily Reset 00:00 + Free Daily Remaining)
DROP FUNCTION IF EXISTS fn_sync_wallet_lazy_rollover(uuid);
CREATE FUNCTION fn_sync_wallet_lazy_rollover(p_owner_id uuid)
RETURNS TABLE (
  tier text,
  is_pro boolean,
  is_pro_expired boolean,
  pro_is_unlimited boolean,
  included_balance_usd numeric(18,6),
  included_allowance_usd numeric(18,6),
  included_resets_at timestamptz,
  topup_active_usd numeric(18,6),
  topup_frozen_usd numeric(18,6),
  total_pro_credit_usd numeric(18,6),
  credit_exhausted boolean,
  daily_spent_usd numeric(18,6),
  daily_resets_at timestamptz,
  free_policy_code text,
  free_promo_label text,
  free_promo_ends_at timestamptz,
  free_is_unlimited boolean,
  free_daily_limit_usd numeric(18,6),
  free_daily_remaining_usd numeric(18,6),
  free_weekly_limit_usd numeric(18,6),
  free_weekly_spent_usd numeric(18,6),
  free_weekly_remaining_usd numeric(18,6),
  free_weekly_resets_at timestamptz,
  free_exhausted_behavior text,
  current_period_end timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_caller_role text;
  v_tz text := 'Asia/Jakarta';
  v_sub RECORD;
  v_is_pro boolean := false;
  v_is_pro_expired boolean := false;
  v_wallet RECORD;
  v_policy RECORD;
  v_next_monday timestamptz;
  v_next_day timestamptz;
  v_now timestamptz := now();
  v_topup_avail numeric(18,6) := 0;
  v_expired_sum numeric(18,6) := 0;
  v_pro_unlimited boolean := false;
  v_daily_limit numeric(18,6);
  v_weekly_limit numeric(18,6);
BEGIN
  v_caller_role := NULLIF(current_setting('role', true), 'none');
  IF v_caller_role = 'meseid_owner_ctx' AND p_owner_id IS DISTINCT FROM app_owner_id() THEN
    RAISE EXCEPTION 'Access denied: caller does not match owner_id';
  END IF;

  SELECT COALESCE(NULLIF(o.timezone, ''), 'Asia/Jakarta') INTO v_tz FROM owners o WHERE o.id = p_owner_id;
  v_tz := COALESCE(v_tz, 'Asia/Jakarta');
  v_next_monday := fn_next_monday_midnight(v_now, v_tz);
  v_next_day := fn_next_day_midnight(v_now, v_tz);

  SELECT s.status, s.current_period_start, s.current_period_end, p.name AS plan_name, COALESCE(p.monthly_credit_usd, 2.000000) AS plan_credit
  INTO v_sub
  FROM subscriptions s JOIN plans p ON p.id = s.plan_id
  WHERE s.owner_id = p_owner_id LIMIT 1;

  IF v_sub.plan_name = 'pro' AND v_sub.status = 'active' AND (v_sub.current_period_end IS NULL OR v_sub.current_period_end > v_now) THEN
    v_is_pro := true;
  ELSIF v_sub.plan_name = 'pro' THEN
    v_is_pro_expired := true;
  END IF;

  INSERT INTO credit_wallets (
    owner_id, included_balance_usd, included_allowance_usd,
    free_weekly_spent_usd, free_weekly_resets_at, daily_spent_usd, daily_resets_at
  )
  VALUES (
    p_owner_id,
    CASE WHEN v_is_pro THEN COALESCE(v_sub.plan_credit, 2.000000) ELSE 0.000000 END,
    COALESCE(NULLIF(v_sub.plan_credit, 0), 2.000000),
    0.000000, v_next_monday, 0.000000, v_next_day
  )
  ON CONFLICT (owner_id) DO NOTHING;

  SELECT * INTO v_wallet FROM credit_wallets WHERE owner_id = p_owner_id FOR UPDATE;
  v_pro_unlimited := (v_is_pro AND COALESCE(v_wallet.pro_is_unlimited, false));

  IF v_wallet.daily_resets_at IS NULL OR v_now >= v_wallet.daily_resets_at THEN
    UPDATE credit_wallets SET daily_spent_usd = 0.000000, daily_resets_at = v_next_day, updated_at = v_now WHERE owner_id = p_owner_id;
    v_wallet.daily_spent_usd := 0.000000;
    v_wallet.daily_resets_at := v_next_day;
  END IF;

  IF v_wallet.free_weekly_resets_at IS NULL OR v_now >= v_wallet.free_weekly_resets_at THEN
    UPDATE credit_wallets
    SET free_weekly_spent_usd = 0.000000,
        free_weekly_resets_at = v_next_monday,
        daily_spent_usd = 0.000000,
        daily_resets_at = v_next_day,
        updated_at = v_now
    WHERE owner_id = p_owner_id;
    v_wallet.free_weekly_spent_usd := 0.000000;
    v_wallet.free_weekly_resets_at := v_next_monday;
    v_wallet.daily_spent_usd := 0.000000;
    v_wallet.daily_resets_at := v_next_day;
  END IF;

  WITH expired AS (
    UPDATE credit_topup_lots SET status = 'expired', updated_at = v_now
    WHERE owner_id = p_owner_id AND status = 'active' AND expires_at IS NOT NULL AND expires_at <= v_now
    RETURNING remaining_usd
  )
  SELECT COALESCE(SUM(remaining_usd), 0) INTO v_expired_sum FROM expired;
  IF v_expired_sum > 0 THEN
    INSERT INTO credit_ledger (owner_id, entry_type, amount_usd, description, actor_type)
    VALUES (p_owner_id, 'topup_expired', -v_expired_sum, 'Saldo top-up kredit melewati masa berlaku.', 'system');
  END IF;

  IF v_is_pro THEN
    IF NOT v_pro_unlimited AND (v_wallet.included_resets_at IS NULL OR v_now >= v_wallet.included_resets_at) THEN
      UPDATE credit_wallets
      SET included_balance_usd = COALESCE(v_sub.plan_credit, 2.000000),
          included_allowance_usd = COALESCE(v_sub.plan_credit, 2.000000),
          included_cycle_start = v_now,
          included_resets_at = LEAST(v_now + interval '30 days', COALESCE(v_sub.current_period_end, v_now + interval '30 days')),
          updated_at = v_now
      WHERE owner_id = p_owner_id RETURNING * INTO v_wallet;

      INSERT INTO credit_ledger (owner_id, entry_type, amount_usd, balance_after_usd, description, actor_type)
      VALUES (p_owner_id, 'pro_included_cycle_grant', v_wallet.included_allowance_usd, v_wallet.included_balance_usd, 'Jatah kredit bulanan Pro ($2.00) siklus 30 hari aktif.', 'system');
    END IF;
  ELSIF v_wallet.included_balance_usd > 0 THEN
    UPDATE credit_wallets SET included_balance_usd = 0.000000, updated_at = v_now WHERE owner_id = p_owner_id;
    v_wallet.included_balance_usd := 0.000000;
  END IF;

  SELECT COALESCE(SUM(remaining_usd), 0.000000) INTO v_topup_avail
  FROM credit_topup_lots WHERE owner_id = p_owner_id AND status = 'active' AND (expires_at IS NULL OR expires_at > v_now);

  SELECT * INTO v_policy FROM fn_resolve_active_free_policy(p_owner_id);
  v_daily_limit := COALESCE(v_policy.daily_credit_usd, 0.010000::numeric(18,6));
  v_weekly_limit := COALESCE(v_policy.weekly_credit_usd, 0.035000::numeric(18,6));

  RETURN QUERY SELECT
    CASE WHEN v_is_pro THEN 'pro'::text ELSE 'gratis'::text END,
    v_is_pro, v_is_pro_expired, v_pro_unlimited,
    v_wallet.included_balance_usd, v_wallet.included_allowance_usd, v_wallet.included_resets_at,
    CASE WHEN v_is_pro THEN v_topup_avail ELSE 0.000000::numeric(18,6) END,
    CASE WHEN v_is_pro THEN 0.000000::numeric(18,6) ELSE v_topup_avail END,
    CASE WHEN v_is_pro THEN ROUND(v_wallet.included_balance_usd + v_topup_avail, 6) ELSE 0.000000::numeric(18,6) END,
    (v_is_pro AND NOT v_pro_unlimited AND ROUND(v_wallet.included_balance_usd + v_topup_avail, 6) <= 0),
    v_wallet.daily_spent_usd, v_wallet.daily_resets_at,
    COALESCE(v_policy.policy_code, 'default_weekly_free'), v_policy.promo_label, v_policy.promo_ends_at,
    COALESCE(v_policy.is_unlimited, false), v_daily_limit,
    CASE WHEN COALESCE(v_policy.is_unlimited, false) THEN v_daily_limit ELSE GREATEST(0.000000::numeric(18,6), v_daily_limit - v_wallet.daily_spent_usd) END,
    v_weekly_limit, v_wallet.free_weekly_spent_usd,
    CASE WHEN COALESCE(v_policy.is_unlimited, false) THEN v_weekly_limit ELSE GREATEST(0.000000::numeric(18,6), v_weekly_limit - v_wallet.free_weekly_spent_usd) END,
    v_wallet.free_weekly_resets_at, COALESCE(v_policy.exhausted_behavior, 'pause_ai'), v_sub.current_period_end;
END;
$$;

-- 6. Grants
REVOKE ALL ON FUNCTION fn_next_day_midnight(timestamptz, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION fn_next_day_midnight(timestamptz, text) TO meseid_owner_ctx, meseid_system_ctx, meseid_admin_ctx;

REVOKE ALL ON FUNCTION fn_resolve_active_free_policy(uuid) FROM PUBLIC, meseid_app;
GRANT EXECUTE ON FUNCTION fn_resolve_active_free_policy(uuid) TO meseid_owner_ctx, meseid_system_ctx, meseid_admin_ctx;

REVOKE ALL ON FUNCTION fn_sync_wallet_lazy_rollover(uuid) FROM PUBLIC, meseid_app;
GRANT EXECUTE ON FUNCTION fn_sync_wallet_lazy_rollover(uuid) TO meseid_owner_ctx, meseid_system_ctx, meseid_admin_ctx;
