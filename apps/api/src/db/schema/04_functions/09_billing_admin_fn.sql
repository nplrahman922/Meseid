-- =============================================================================
-- 04_functions/09_billing_admin_fn.sql
-- Admin-only USD credit adjustment and Pro Unlimited toggle functions
-- (SECURITY DEFINER).
-- =============================================================================

-- 1. Admin Manual Credit Grant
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

-- 2. Admin Toggle Pro Unlimited Mode
CREATE OR REPLACE FUNCTION fn_admin_set_pro_unlimited(
  p_owner_id uuid,
  p_is_unlimited boolean,
  p_reason text DEFAULT NULL,
  p_admin_email text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_caller_role text;
  v_owner_exists boolean;
  v_pro_plan_id uuid;
  v_snap RECORD;
  v_desc text;
BEGIN
  v_caller_role := NULLIF(current_setting('role', true), 'none');
  IF v_caller_role = 'meseid_owner_ctx' THEN
    RAISE EXCEPTION 'Permission denied: admin or system context required';
  END IF;

  SELECT EXISTS(SELECT 1 FROM owners WHERE id = p_owner_id) INTO v_owner_exists;
  IF NOT v_owner_exists THEN
    RAISE EXCEPTION 'OWNER_NOT_FOUND';
  END IF;

  IF p_is_unlimited THEN
    SELECT id INTO v_pro_plan_id FROM plans WHERE name = 'pro' LIMIT 1;
    IF v_pro_plan_id IS NULL THEN
      RAISE EXCEPTION 'PRO_PLAN_NOT_FOUND';
    END IF;

    INSERT INTO subscriptions (owner_id, plan_id, status, current_period_start, current_period_end)
    VALUES (p_owner_id, v_pro_plan_id, 'active', now(), NULL)
    ON CONFLICT (owner_id) DO UPDATE
    SET plan_id = v_pro_plan_id,
        status = 'active',
        current_period_end = CASE
          WHEN subscriptions.current_period_end IS NOT NULL AND subscriptions.current_period_end > now()
            THEN subscriptions.current_period_end
          ELSE NULL
        END,
        updated_at = now();
  END IF;

  PERFORM fn_sync_wallet_lazy_rollover(p_owner_id);

  UPDATE credit_wallets
  SET pro_is_unlimited = COALESCE(p_is_unlimited, false), updated_at = now()
  WHERE owner_id = p_owner_id;

  SELECT * INTO v_snap FROM fn_sync_wallet_lazy_rollover(p_owner_id);

  v_desc := COALESCE(
    NULLIF(trim(p_reason), ''),
    CASE
      WHEN p_is_unlimited THEN 'Mode akun diubah Admin menjadi Pro Unlimited (tanpa batas kredit).'
      ELSE 'Mode Pro Unlimited dinonaktifkan Admin; kembali ke Pro Saldo reguler.'
    END
  );

  INSERT INTO credit_ledger (
    owner_id, entry_type, amount_usd, balance_after_usd, description, actor_type, actor_id, metadata
  ) VALUES (
    p_owner_id, 'admin_credit_adjust', 0.000000, v_snap.total_pro_credit_usd, v_desc,
    'admin', p_admin_email, jsonb_build_object('pro_is_unlimited', COALESCE(p_is_unlimited, false))
  );

  RETURN jsonb_build_object(
    'owner_id', p_owner_id,
    'pro_is_unlimited', v_snap.pro_is_unlimited,
    'total_pro_credit_usd', v_snap.total_pro_credit_usd
  );
END;
$$;
