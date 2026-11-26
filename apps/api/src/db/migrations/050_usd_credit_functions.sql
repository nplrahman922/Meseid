-- Migration: 050_usd_credit_functions.sql
-- Description: SECURITY DEFINER billing, lazy rollover, weekly Free quota, USD credit consumption & Midtrans activation functions.

-- 1. Helper: Compute Next Monday 00:00 in owner's timezone
CREATE OR REPLACE FUNCTION fn_next_monday_midnight(p_now timestamptz, p_tz text)
RETURNS timestamptz
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_tz text := COALESCE(NULLIF(p_tz, ''), 'Asia/Jakarta');
  v_local timestamp;
  v_dow integer;
  v_days_ahead integer;
  v_next_local timestamp;
BEGIN
  v_local := p_now AT TIME ZONE v_tz;
  v_dow := EXTRACT(ISODOW FROM v_local)::integer; -- 1 = Monday .. 7 = Sunday
  v_days_ahead := 8 - v_dow; -- always jumps to next Monday 00:00 (1..7 days ahead)
  v_next_local := date_trunc('day', v_local) + (v_days_ahead || ' days')::interval;
  RETURN v_next_local AT TIME ZONE v_tz;
END;
$$;

-- 2. Resolve active Free Quota Policy (owner promo > global promo > default_weekly_free)
CREATE OR REPLACE FUNCTION fn_resolve_active_free_policy(p_owner_id uuid)
RETURNS TABLE (
  policy_id uuid,
  policy_code text,
  display_name text,
  promo_label text,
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
    fqp.id,
    fqp.policy_code,
    fqp.display_name,
    fqp.promo_label,
    fqp.weekly_credit_usd,
    fqp.exhausted_behavior,
    fqp.is_unlimited,
    fqp.promo_ends_at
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

-- 3. Sync Wallet & Lazy Rollover (Weekly Free Reset Monday 00:00 + Monthly Pro $2.00 Rollover + Expired Top-up Sweep)
CREATE OR REPLACE FUNCTION fn_sync_wallet_lazy_rollover(p_owner_id uuid)
RETURNS TABLE (
  tier text,
  is_pro boolean,
  is_pro_expired boolean,
  included_balance_usd numeric(18,6),
  included_allowance_usd numeric(18,6),
  included_resets_at timestamptz,
  topup_active_usd numeric(18,6),
  topup_frozen_usd numeric(18,6),
  total_pro_credit_usd numeric(18,6),
  credit_exhausted boolean,
  free_policy_code text,
  free_promo_label text,
  free_promo_ends_at timestamptz,
  free_is_unlimited boolean,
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
  v_now timestamptz := now();
  v_topup_avail numeric(18,6) := 0;
  v_expired_sum numeric(18,6) := 0;
BEGIN
  v_caller_role := NULLIF(current_setting('role', true), 'none');
  IF v_caller_role = 'meseid_owner_ctx' AND p_owner_id IS DISTINCT FROM app_owner_id() THEN
    RAISE EXCEPTION 'Access denied: caller does not match owner_id';
  END IF;

  SELECT COALESCE(o.timezone, 'Asia/Jakarta') INTO v_tz FROM owners o WHERE o.id = p_owner_id;
  v_tz := COALESCE(v_tz, 'Asia/Jakarta');
  v_next_monday := fn_next_monday_midnight(v_now, v_tz);

  SELECT s.status, s.current_period_start, s.current_period_end, p.name AS plan_name, COALESCE(p.monthly_credit_usd, 2.000000) AS plan_credit
  INTO v_sub
  FROM subscriptions s
  JOIN plans p ON p.id = s.plan_id
  WHERE s.owner_id = p_owner_id
  LIMIT 1;

  IF v_sub.plan_name = 'pro' AND v_sub.status = 'active' AND (v_sub.current_period_end IS NULL OR v_sub.current_period_end > v_now) THEN
    v_is_pro := true;
  ELSIF v_sub.plan_name = 'pro' THEN
    v_is_pro_expired := true;
  END IF;

  INSERT INTO credit_wallets (owner_id, included_balance_usd, included_allowance_usd, free_weekly_spent_usd, free_weekly_resets_at)
  VALUES (
    p_owner_id,
    CASE WHEN v_is_pro THEN COALESCE(v_sub.plan_credit, 2.000000) ELSE 0.000000 END,
    COALESCE(NULLIF(v_sub.plan_credit, 0), 2.000000),
    0.000000,
    v_next_monday
  )
  ON CONFLICT (owner_id) DO NOTHING;

  SELECT * INTO v_wallet FROM credit_wallets WHERE owner_id = p_owner_id FOR UPDATE;

  -- Lazy Monday 00:00 weekly Free reset
  IF v_wallet.free_weekly_resets_at IS NULL OR v_now >= v_wallet.free_weekly_resets_at THEN
    UPDATE credit_wallets
    SET free_weekly_spent_usd = 0.000000,
        free_weekly_resets_at = v_next_monday,
        updated_at = v_now
    WHERE owner_id = p_owner_id;
    v_wallet.free_weekly_spent_usd := 0.000000;
    v_wallet.free_weekly_resets_at := v_next_monday;
  END IF;

  -- Expire stale topup lots atomically
  WITH expired AS (
    UPDATE credit_topup_lots
    SET status = 'expired', updated_at = v_now
    WHERE owner_id = p_owner_id
      AND status = 'active'
      AND expires_at IS NOT NULL
      AND expires_at <= v_now
    RETURNING remaining_usd
  )
  SELECT COALESCE(SUM(remaining_usd), 0) INTO v_expired_sum FROM expired;

  IF v_expired_sum > 0 THEN
    INSERT INTO credit_ledger (owner_id, entry_type, amount_usd, description, actor_type)
    VALUES (p_owner_id, 'topup_expired', -v_expired_sum, 'Saldo top-up kredit melewati masa berlaku.', 'system');
  END IF;

  -- Lazy Monthly $2.00 Rollover for Active Pro (including Yearly Pro)
  IF v_is_pro THEN
    IF v_wallet.included_resets_at IS NULL OR v_now >= v_wallet.included_resets_at THEN
      UPDATE credit_wallets
      SET included_balance_usd = COALESCE(v_sub.plan_credit, 2.000000),
          included_allowance_usd = COALESCE(v_sub.plan_credit, 2.000000),
          included_cycle_start = v_now,
          included_resets_at = LEAST(v_now + interval '30 days', COALESCE(v_sub.current_period_end, v_now + interval '30 days')),
          updated_at = v_now
      WHERE owner_id = p_owner_id
      RETURNING * INTO v_wallet;

      INSERT INTO credit_ledger (
        owner_id, entry_type, amount_usd, balance_after_usd, description, actor_type
      ) VALUES (
        p_owner_id,
        'pro_included_cycle_grant',
        v_wallet.included_allowance_usd,
        v_wallet.included_balance_usd,
        'Jatah kredit bulanan Pro ($2.00) siklus 30 hari aktif.',
        'system'
      );
    END IF;
  ELSE
    IF v_wallet.included_balance_usd > 0 THEN
      UPDATE credit_wallets SET included_balance_usd = 0.000000, updated_at = v_now WHERE owner_id = p_owner_id;
      v_wallet.included_balance_usd := 0.000000;
    END IF;
  END IF;

  SELECT COALESCE(SUM(remaining_usd), 0.000000) INTO v_topup_avail
  FROM credit_topup_lots
  WHERE owner_id = p_owner_id AND status = 'active' AND (expires_at IS NULL OR expires_at > v_now);

  SELECT * INTO v_policy FROM fn_resolve_active_free_policy(p_owner_id);

  RETURN QUERY SELECT
    CASE WHEN v_is_pro THEN 'pro'::text ELSE 'gratis'::text END,
    v_is_pro,
    v_is_pro_expired,
    v_wallet.included_balance_usd,
    v_wallet.included_allowance_usd,
    v_wallet.included_resets_at,
    CASE WHEN v_is_pro THEN v_topup_avail ELSE 0.000000::numeric(18,6) END,
    CASE WHEN v_is_pro THEN 0.000000::numeric(18,6) ELSE v_topup_avail END,
    CASE WHEN v_is_pro THEN ROUND(v_wallet.included_balance_usd + v_topup_avail, 6) ELSE 0.000000::numeric(18,6) END,
    (v_is_pro AND ROUND(v_wallet.included_balance_usd + v_topup_avail, 6) <= 0),
    COALESCE(v_policy.policy_code, 'default_weekly_free'),
    v_policy.promo_label,
    v_policy.promo_ends_at,
    COALESCE(v_policy.is_unlimited, false),
    COALESCE(v_policy.weekly_credit_usd, 0.035000::numeric(18,6)),
    v_wallet.free_weekly_spent_usd,
    CASE
      WHEN COALESCE(v_policy.is_unlimited, false) THEN COALESCE(v_policy.weekly_credit_usd, 0.035000::numeric(18,6))
      ELSE GREATEST(0.000000::numeric(18,6), COALESCE(v_policy.weekly_credit_usd, 0.035000::numeric(18,6)) - v_wallet.free_weekly_spent_usd)
    END,
    v_wallet.free_weekly_resets_at,
    COALESCE(v_policy.exhausted_behavior, 'pause_ai'),
    v_sub.current_period_end;
END;
$$;

-- 4. Consume Credit USD Atomically (Pro 1.25x included-then-FIFO-topup; Free/Fallback Guardrail 1.0x weekly cap)
CREATE OR REPLACE FUNCTION fn_consume_credit_usd(
  p_owner_id uuid,
  p_request_id text,
  p_model text,
  p_feature text,
  p_provider_cost_usd numeric,
  p_is_guardrail boolean DEFAULT false,
  p_input_tokens integer DEFAULT 0,
  p_output_tokens integer DEFAULT 0,
  p_latency_ms integer DEFAULT 0
)
RETURNS TABLE (
  recorded boolean,
  billing_mode text,
  billed_cost_usd numeric(18,6),
  remaining_pro_usd numeric(18,6),
  remaining_free_weekly_usd numeric(18,6),
  credit_exhausted boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_caller_role text;
  v_snap RECORD;
  v_cost numeric(18,6) := GREATEST(0.000000, ROUND(COALESCE(p_provider_cost_usd, 0), 6));
  v_billed numeric(18,6) := 0.000000;
  v_mode text := 'free_weekly';
  v_deduct_inc numeric(18,6) := 0;
  v_rem numeric(18,6) := 0;
  v_overage numeric(18,6) := 0;
  v_lot RECORD;
  v_new_pro numeric(18,6) := 0;
  v_new_free numeric(18,6) := 0;
  v_entry text;
BEGIN
  v_caller_role := NULLIF(current_setting('role', true), 'none');
  IF v_caller_role = 'meseid_owner_ctx' AND p_owner_id IS DISTINCT FROM app_owner_id() THEN
    RAISE EXCEPTION 'Access denied: caller does not match owner_id';
  END IF;

  IF EXISTS (SELECT 1 FROM token_usage_logs WHERE request_id = p_request_id) THEN
    SELECT * INTO v_snap FROM fn_sync_wallet_lazy_rollover(p_owner_id);
    RETURN QUERY SELECT false, 'duplicate'::text, 0.000000::numeric(18,6), v_snap.total_pro_credit_usd, v_snap.free_weekly_remaining_usd, v_snap.credit_exhausted;
    RETURN;
  END IF;

  SELECT * INTO v_snap FROM fn_sync_wallet_lazy_rollover(p_owner_id);

  IF v_snap.is_pro AND v_snap.total_pro_credit_usd > 0 THEN
    v_billed := ROUND(v_cost * 1.25, 6);
    v_mode := 'pro_wallet';
    v_rem := v_billed;

    IF v_snap.included_balance_usd > 0 AND v_rem > 0 THEN
      v_deduct_inc := LEAST(v_snap.included_balance_usd, v_rem);
      UPDATE credit_wallets
      SET included_balance_usd = GREATEST(0, included_balance_usd - v_deduct_inc), updated_at = now()
      WHERE owner_id = p_owner_id;
      v_rem := v_rem - v_deduct_inc;
    END IF;

    IF v_rem > 0 THEN
      FOR v_lot IN
        SELECT id, remaining_usd FROM credit_topup_lots
        WHERE owner_id = p_owner_id AND status = 'active' AND (expires_at IS NULL OR expires_at > now()) AND remaining_usd > 0
        ORDER BY expires_at ASC NULLS LAST, created_at ASC FOR UPDATE
      LOOP
        IF v_lot.remaining_usd >= v_rem THEN
          UPDATE credit_topup_lots
          SET remaining_usd = remaining_usd - v_rem,
              status = CASE WHEN remaining_usd - v_rem <= 0 THEN 'exhausted' ELSE 'active' END,
              updated_at = now()
          WHERE id = v_lot.id;
          v_rem := 0;
          EXIT;
        ELSE
          v_rem := v_rem - v_lot.remaining_usd;
          UPDATE credit_topup_lots SET remaining_usd = 0, status = 'exhausted', updated_at = now() WHERE id = v_lot.id;
        END IF;
      END LOOP;
    END IF;

    v_overage := GREATEST(0, v_rem);
    SELECT COALESCE(included_balance_usd, 0) INTO v_new_pro FROM credit_wallets WHERE owner_id = p_owner_id;
    SELECT v_new_pro + COALESCE(SUM(remaining_usd), 0) INTO v_new_pro FROM credit_topup_lots WHERE owner_id = p_owner_id AND status = 'active';

    IF v_billed > 0 THEN
      INSERT INTO credit_ledger (
        owner_id, request_id, entry_type, amount_usd, provider_cost_usd, billed_cost_usd, balance_after_usd, description, actor_type, metadata
      ) VALUES (
        p_owner_id, p_request_id, 'pro_usage_deduct', -(v_billed - v_overage), v_cost, v_billed, v_new_pro,
        'Pemakaian AI ' || p_model || ' (' || p_feature || ', margin layanan 1.25x)', 'system',
        jsonb_build_object('model', p_model, 'feature', p_feature, 'is_guardrail', p_is_guardrail)
      );
      IF v_overage > 0 THEN
        INSERT INTO credit_ledger (
          owner_id, request_id, entry_type, amount_usd, provider_cost_usd, billed_cost_usd, balance_after_usd, description, actor_type
        ) VALUES (
          p_owner_id, p_request_id || ':overage', 'overage_uncollected', 0, v_overage, v_overage, 0,
          'Selisih overrun saldo tipis (di-clamp ke $0.00)', 'system'
        );
      END IF;
    END IF;
    v_new_free := v_snap.free_weekly_remaining_usd;
  ELSE
    -- Free tier or Pro at $0.00 fallback (Nemotron Free + Guardrail) -> tracked against weekly policy
    v_billed := v_cost;
    v_mode := CASE WHEN v_snap.free_is_unlimited THEN 'free_promo_unlimited' ELSE 'free_weekly' END;
    IF v_billed > 0 THEN
      UPDATE credit_wallets
      SET free_weekly_spent_usd = free_weekly_spent_usd + v_billed, updated_at = now()
      WHERE owner_id = p_owner_id
      RETURNING GREATEST(0, v_snap.free_weekly_limit_usd - free_weekly_spent_usd) INTO v_new_free;

      v_entry := CASE WHEN v_snap.free_is_unlimited THEN 'free_promo_guardrail_usage' ELSE 'free_guardrail_usage' END;
      INSERT INTO credit_ledger (
        owner_id, request_id, entry_type, amount_usd, provider_cost_usd, billed_cost_usd, balance_after_usd, description, actor_type, metadata
      ) VALUES (
        p_owner_id, p_request_id, v_entry, -v_billed, v_cost, v_billed, v_new_free,
        'Pemakaian ' || p_model || ' (' || p_feature || ')', 'system',
        jsonb_build_object('policy_code', v_snap.free_policy_code, 'is_unlimited', v_snap.free_is_unlimited, 'is_pro_fallback', v_snap.is_pro)
      );
    ELSE
      v_new_free := v_snap.free_weekly_remaining_usd;
    END IF;
    v_new_pro := v_snap.total_pro_credit_usd;
  END IF;

  INSERT INTO token_usage_logs (
    owner_id, request_id, model, feature, input_tokens, output_tokens, total_tokens,
    cost_estimate, provider_cost_usd, billed_cost_usd, billing_mode, is_guardrail, latency_ms, status
  ) VALUES (
    p_owner_id, p_request_id, p_model, p_feature, GREATEST(0, COALESCE(p_input_tokens, 0)), GREATEST(0, COALESCE(p_output_tokens, 0)),
    GREATEST(0, COALESCE(p_input_tokens, 0)) + GREATEST(0, COALESCE(p_output_tokens, 0)),
    v_billed, v_cost, v_billed, v_mode, COALESCE(p_is_guardrail, false), GREATEST(0, COALESCE(p_latency_ms, 0)), 'ok'
  );

  RETURN QUERY SELECT true, v_mode, v_billed, COALESCE(v_new_pro, 0.000000::numeric(18,6)), COALESCE(v_new_free, 0.000000::numeric(18,6)), (v_snap.is_pro AND COALESCE(v_new_pro, 0) <= 0);
END;
$$;

-- 5. Upgraded fn_activate_subscription (Quote Lock IDR verification + Top-Up Lots + Early Renewal Protection)
CREATE OR REPLACE FUNCTION fn_activate_subscription(p_order_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_caller_role text;
  v_pay RECORD;
  v_pkg RECORD;
  v_plan RECORD;
  v_billing_period text;
  v_locked_idr numeric(18,2);
  v_duration_days integer;
  v_duration interval;
  v_credit_usd numeric(18,6);
  v_existing_sub RECORD;
  v_wallet RECORD;
  v_should_grant_cycle boolean := false;
BEGIN
  v_caller_role := NULLIF(current_setting('role', true), 'none');
  IF v_caller_role = 'meseid_owner_ctx' THEN
    RAISE EXCEPTION 'Permission denied: fn_activate_subscription requires system or admin context';
  END IF;

  SELECT * INTO v_pay FROM payment_history WHERE order_id = p_order_id FOR UPDATE;
  IF v_pay.id IS NULL THEN
    RAISE EXCEPTION 'Order % not found in payment_history', p_order_id;
  END IF;

  IF (v_pay.metadata->>'activated')::boolean IS TRUE THEN
    RETURN jsonb_build_object('status', 'already_processed', 'order_id', p_order_id);
  END IF;

  IF v_pay.signature_verified IS NOT TRUE THEN
    RAISE EXCEPTION 'Signature not verified for order %', p_order_id;
  END IF;

  IF v_pay.status NOT IN ('settlement', 'capture') THEN
    RETURN jsonb_build_object('status', 'unpaid_or_failed', 'order_id', p_order_id, 'payment_status', v_pay.status);
  END IF;

  v_locked_idr := NULLIF(v_pay.metadata->>'locked_amount_idr', '')::numeric(18,2);
  IF v_locked_idr IS NOT NULL AND v_pay.gross_amount <> v_locked_idr THEN
    RAISE EXCEPTION 'Payment gross_amount % does not match locked_amount_idr %', v_pay.gross_amount, v_locked_idr;
  END IF;

  IF v_pay.product_type = 'topup' THEN
    SELECT * INTO v_pkg FROM topup_packages WHERE name = COALESCE(v_pay.metadata->>'package_code', v_pay.metadata->>'package', 'credit_standard');
    IF v_pkg.id IS NULL THEN
      RAISE EXCEPTION 'Topup package not found for order %', p_order_id;
    END IF;

    v_credit_usd := COALESCE(NULLIF(v_pay.metadata->>'credit_usd_amount', '')::numeric(18,6), v_pkg.credit_usd_amount);
    v_duration_days := COALESCE(v_pkg.duration_days, 90);

    INSERT INTO credit_topup_lots (owner_id, package_code, order_id, source, purchased_usd, remaining_usd, expires_at, status)
    VALUES (v_pay.owner_id, v_pkg.name, p_order_id, 'topup', v_credit_usd, v_credit_usd, now() + (v_duration_days || ' days')::interval, 'active');

    INSERT INTO credit_ledger (owner_id, order_id, entry_type, amount_usd, description, actor_type, metadata)
    VALUES (
      v_pay.owner_id, p_order_id, 'pro_topup_purchase', v_credit_usd,
      'Top-Up ' || v_pkg.display_name || ' (+$' || trim(to_char(v_credit_usd, 'FM999990.00')) || ')',
      'midtrans', jsonb_build_object('package_code', v_pkg.name, 'gross_amount_idr', v_pay.gross_amount)
    );

    UPDATE payment_history
    SET metadata = metadata || jsonb_build_object('activated', true, 'activated_at', now(), 'credit_usd_amount', v_credit_usd),
        updated_at = now()
    WHERE id = v_pay.id;

    RETURN jsonb_build_object('status', 'activated', 'order_id', p_order_id, 'product_type', 'topup', 'credit_usd_amount', v_credit_usd);
  END IF;

  -- Subscription activation
  SELECT * INTO v_plan FROM plans WHERE name = COALESCE(v_pay.metadata->>'plan', 'pro');
  IF v_plan.id IS NULL THEN
    RAISE EXCEPTION 'Target plan not found for order %', p_order_id;
  END IF;

  v_billing_period := COALESCE(v_pay.metadata->>'billing_period', 'monthly');
  SELECT duration_days INTO v_duration_days FROM plan_prices WHERE plan_id = v_plan.id AND billing_period = v_billing_period;
  IF v_duration_days IS NULL THEN
    v_duration_days := CASE WHEN v_billing_period = 'yearly' THEN 365 ELSE 30 END;
  END IF;
  v_duration := (v_duration_days || ' days')::interval;

  SELECT s.plan_id, p.name AS plan_name, s.status, s.current_period_end
  INTO v_existing_sub
  FROM subscriptions s JOIN plans p ON p.id = s.plan_id
  WHERE s.owner_id = v_pay.owner_id;

  v_should_grant_cycle := (
    v_existing_sub.plan_name IS DISTINCT FROM 'pro'
    OR v_existing_sub.status IS DISTINCT FROM 'active'
    OR v_existing_sub.current_period_end IS NULL
    OR v_existing_sub.current_period_end <= now()
  );

  INSERT INTO subscriptions (owner_id, plan_id, status, current_period_start, current_period_end)
  VALUES (v_pay.owner_id, v_plan.id, 'active', now(), now() + v_duration)
  ON CONFLICT (owner_id) DO UPDATE
  SET plan_id = v_plan.id,
      status = 'active',
      current_period_end = CASE
        WHEN subscriptions.current_period_end IS NOT NULL AND subscriptions.current_period_end > now() AND v_existing_sub.plan_name = 'pro'
          THEN subscriptions.current_period_end + v_duration
        ELSE now() + v_duration
      END,
      updated_at = now();

  IF v_should_grant_cycle THEN
    v_credit_usd := COALESCE(NULLIF(v_plan.monthly_credit_usd, 0), 2.000000);
    INSERT INTO credit_wallets (owner_id, included_balance_usd, included_allowance_usd, included_cycle_start, included_resets_at)
    VALUES (v_pay.owner_id, v_credit_usd, v_credit_usd, now(), now() + interval '30 days')
    ON CONFLICT (owner_id) DO UPDATE
    SET included_balance_usd = v_credit_usd,
        included_allowance_usd = v_credit_usd,
        included_cycle_start = now(),
        included_resets_at = now() + interval '30 days',
        updated_at = now();

    INSERT INTO credit_ledger (owner_id, order_id, entry_type, amount_usd, balance_after_usd, description, actor_type)
    VALUES (
      v_pay.owner_id, p_order_id, 'pro_included_cycle_grant', v_credit_usd, v_credit_usd,
      'Aktivasi Paket Pro (' || v_billing_period || ') termasuk kredit bulanan $2.00.', 'midtrans'
    );
  END IF;

  UPDATE payment_history
  SET metadata = metadata || jsonb_build_object('activated', true, 'activated_at', now(), 'period', v_billing_period),
      updated_at = now()
  WHERE id = v_pay.id;

  RETURN jsonb_build_object('status', 'activated', 'order_id', p_order_id, 'plan', v_plan.name, 'period', v_billing_period);
END;
$$;

-- 6. Admin Manual Credit Grant / Adjustment (Backend ready for Admin UI Phase 2)
CREATE OR REPLACE FUNCTION fn_admin_adjust_credit_usd(
  p_owner_id uuid,
  p_amount_usd numeric,
  p_expires_days integer DEFAULT 90,
  p_reason text DEFAULT 'Manual grant oleh Admin',
  p_admin_email text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_caller_role text;
  v_amt numeric(18,6) := ROUND(COALESCE(p_amount_usd, 0), 6);
  v_exp timestamptz := CASE WHEN COALESCE(p_expires_days, 0) > 0 THEN now() + (p_expires_days || ' days')::interval ELSE NULL END;
  v_snap RECORD;
BEGIN
  v_caller_role := NULLIF(current_setting('role', true), 'none');
  IF v_caller_role = 'meseid_owner_ctx' THEN
    RAISE EXCEPTION 'Permission denied: admin or system context required';
  END IF;
  IF v_amt <= 0 THEN
    RAISE EXCEPTION 'p_amount_usd must be positive';
  END IF;

  PERFORM fn_sync_wallet_lazy_rollover(p_owner_id);

  INSERT INTO credit_topup_lots (owner_id, package_code, source, purchased_usd, remaining_usd, expires_at, status)
  VALUES (p_owner_id, 'admin_grant', 'admin_grant', v_amt, v_amt, v_exp, 'active');

  SELECT * INTO v_snap FROM fn_sync_wallet_lazy_rollover(p_owner_id);

  INSERT INTO credit_ledger (owner_id, entry_type, amount_usd, balance_after_usd, description, actor_type, actor_id, metadata)
  VALUES (
    p_owner_id, 'admin_credit_grant', v_amt, v_snap.total_pro_credit_usd,
    COALESCE(p_reason, 'Manual grant oleh Admin'), 'admin', p_admin_email,
    jsonb_build_object('expires_days', p_expires_days)
  );

  RETURN jsonb_build_object('granted_usd', v_amt, 'total_pro_credit_usd', v_snap.total_pro_credit_usd);
END;
$$;

-- Grants
REVOKE ALL ON FUNCTION fn_next_monday_midnight(timestamptz, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION fn_next_monday_midnight(timestamptz, text) TO meseid_owner_ctx, meseid_system_ctx, meseid_admin_ctx;

REVOKE ALL ON FUNCTION fn_resolve_active_free_policy(uuid) FROM PUBLIC, meseid_app;
GRANT EXECUTE ON FUNCTION fn_resolve_active_free_policy(uuid) TO meseid_owner_ctx, meseid_system_ctx, meseid_admin_ctx;

REVOKE ALL ON FUNCTION fn_sync_wallet_lazy_rollover(uuid) FROM PUBLIC, meseid_app;
GRANT EXECUTE ON FUNCTION fn_sync_wallet_lazy_rollover(uuid) TO meseid_owner_ctx, meseid_system_ctx, meseid_admin_ctx;

REVOKE ALL ON FUNCTION fn_consume_credit_usd(uuid, text, text, text, numeric, boolean, integer, integer, integer) FROM PUBLIC, meseid_app;
GRANT EXECUTE ON FUNCTION fn_consume_credit_usd(uuid, text, text, text, numeric, boolean, integer, integer, integer) TO meseid_owner_ctx, meseid_system_ctx;

REVOKE ALL ON FUNCTION fn_activate_subscription(text) FROM PUBLIC, meseid_app;
GRANT EXECUTE ON FUNCTION fn_activate_subscription(text) TO meseid_system_ctx, meseid_admin_ctx;

REVOKE ALL ON FUNCTION fn_admin_adjust_credit_usd(uuid, numeric, integer, text, text) FROM PUBLIC, meseid_app;
GRANT EXECUTE ON FUNCTION fn_admin_adjust_credit_usd(uuid, numeric, integer, text, text) TO meseid_system_ctx, meseid_admin_ctx;
