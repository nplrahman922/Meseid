-- =============================================================================
-- 04_functions/07_billing_credit_fn.sql
-- USD credit consumption, Midtrans subscription/top-up activation, and Admin
-- manual credit grant / Pro Unlimited toggle functions (SECURITY DEFINER).
-- =============================================================================

-- 1. Atomic USD Credit Consumption (Pro Unlimited / Pro Saldo 1.25x / Free Guardrail)
CREATE OR REPLACE FUNCTION fn_consume_credit_usd(
  p_owner_id uuid, p_request_id text, p_model text, p_feature text,
  p_provider_cost_usd numeric, p_is_guardrail boolean DEFAULT false,
  p_input_tokens integer DEFAULT 0, p_output_tokens integer DEFAULT 0, p_latency_ms integer DEFAULT 0
)
RETURNS TABLE (
  recorded boolean, billing_mode text, billed_cost_usd numeric(18,6),
  remaining_pro_usd numeric(18,6), remaining_free_weekly_usd numeric(18,6), credit_exhausted boolean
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

  IF v_snap.is_pro AND v_snap.pro_is_unlimited THEN
    v_mode := 'pro_unlimited';
    v_billed := 0.000000;
    v_new_pro := v_snap.total_pro_credit_usd;
    v_new_free := v_snap.free_weekly_remaining_usd;
    IF v_cost > 0 THEN
      UPDATE credit_wallets SET daily_spent_usd = daily_spent_usd + v_cost, updated_at = now() WHERE owner_id = p_owner_id;
      INSERT INTO credit_ledger (
        owner_id, request_id, entry_type, amount_usd, provider_cost_usd, billed_cost_usd, balance_after_usd, description, actor_type, metadata
      ) VALUES (
        p_owner_id, p_request_id, 'pro_unlimited_usage', 0.000000, v_cost, 0.000000, v_new_pro,
        'Pemakaian AI ' || p_model || ' (' || p_feature || ', Pro Unlimited)', 'system',
        jsonb_build_object('model', p_model, 'feature', p_feature, 'is_guardrail', p_is_guardrail, 'pro_unlimited', true)
      );
    END IF;
  ELSIF v_snap.is_pro AND v_snap.total_pro_credit_usd > 0 THEN
    v_billed := ROUND(v_cost * 1.25, 6);
    v_mode := 'pro_wallet';
    v_rem := v_billed;

    IF v_snap.included_balance_usd > 0 AND v_rem > 0 THEN
      v_deduct_inc := LEAST(v_snap.included_balance_usd, v_rem);
      UPDATE credit_wallets SET included_balance_usd = GREATEST(0, included_balance_usd - v_deduct_inc), updated_at = now() WHERE owner_id = p_owner_id;
      v_rem := v_rem - v_deduct_inc;
    END IF;

    IF v_rem > 0 THEN
      FOR v_lot IN
        SELECT id, remaining_usd FROM credit_topup_lots
        WHERE owner_id = p_owner_id AND status = 'active' AND (expires_at IS NULL OR expires_at > now()) AND remaining_usd > 0
        ORDER BY expires_at ASC NULLS LAST, created_at ASC FOR UPDATE
      LOOP
        IF v_lot.remaining_usd >= v_rem THEN
          UPDATE credit_topup_lots SET remaining_usd = remaining_usd - v_rem, status = CASE WHEN remaining_usd - v_rem <= 0 THEN 'exhausted' ELSE 'active' END, updated_at = now() WHERE id = v_lot.id;
          v_rem := 0; EXIT;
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
      UPDATE credit_wallets SET daily_spent_usd = daily_spent_usd + (v_billed - v_overage), updated_at = now() WHERE owner_id = p_owner_id;
      INSERT INTO credit_ledger (
        owner_id, request_id, entry_type, amount_usd, provider_cost_usd, billed_cost_usd, balance_after_usd, description, actor_type, metadata
      ) VALUES (
        p_owner_id, p_request_id, 'pro_usage_deduct', -(v_billed - v_overage), v_cost, v_billed, v_new_pro,
        'Pemakaian AI ' || p_model || ' (' || p_feature || ')', 'system',
        jsonb_build_object('model', p_model, 'feature', p_feature, 'is_guardrail', p_is_guardrail)
      );
      IF v_overage > 0 THEN
        INSERT INTO credit_ledger (owner_id, request_id, entry_type, amount_usd, provider_cost_usd, billed_cost_usd, balance_after_usd, description, actor_type)
        VALUES (p_owner_id, p_request_id || ':overage', 'overage_uncollected', 0, v_overage, v_overage, 0, 'Selisih overrun saldo tipis (di-clamp ke $0.00)', 'system');
      END IF;
    END IF;
    v_new_free := v_snap.free_weekly_remaining_usd;
  ELSE
    v_billed := v_cost;
    v_mode := CASE WHEN v_snap.free_is_unlimited THEN 'free_promo_unlimited' ELSE 'free_weekly' END;
    IF v_billed > 0 THEN
      UPDATE credit_wallets
      SET free_weekly_spent_usd = free_weekly_spent_usd + v_billed,
          daily_spent_usd = daily_spent_usd + v_billed,
          updated_at = now()
      WHERE owner_id = p_owner_id
      RETURNING GREATEST(0, v_snap.free_weekly_limit_usd - free_weekly_spent_usd) INTO v_new_free;

      v_entry := CASE WHEN v_snap.free_is_unlimited THEN 'free_promo_guardrail_usage' ELSE 'free_guardrail_usage' END;
      INSERT INTO credit_ledger (owner_id, request_id, entry_type, amount_usd, provider_cost_usd, billed_cost_usd, balance_after_usd, description, actor_type, metadata)
      VALUES (p_owner_id, p_request_id, v_entry, -v_billed, v_cost, v_billed, v_new_free, 'Pemakaian ' || p_model || ' (' || p_feature || ')', 'system',
        jsonb_build_object('policy_code', v_snap.free_policy_code, 'is_unlimited', v_snap.free_is_unlimited, 'is_pro_fallback', v_snap.is_pro));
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

  RETURN QUERY SELECT true, v_mode, v_billed, COALESCE(v_new_pro, 0.000000::numeric(18,6)), COALESCE(v_new_free, 0.000000::numeric(18,6)), (v_snap.is_pro AND NOT v_snap.pro_is_unlimited AND COALESCE(v_new_pro, 0) <= 0);
END;
$$;

-- 2. Activate Midtrans Subscription or Top-Up Order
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
