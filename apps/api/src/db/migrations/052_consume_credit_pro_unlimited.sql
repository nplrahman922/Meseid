-- Migration: 052_consume_credit_pro_unlimited.sql
-- Description: Update fn_consume_credit_usd for Pro Unlimited (0 deduct + daily tracking), Pro Saldo (clean description), and Free daily+weekly quota tracking.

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
