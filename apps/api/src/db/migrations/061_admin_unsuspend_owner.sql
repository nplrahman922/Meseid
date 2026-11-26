-- Migration: 061_admin_unsuspend_owner.sql
-- Description: Menambahkan fungsi SECURITY DEFINER fn_unsuspend_owner untuk mengaktifkan kembali
--              tenant owner yang ditangguhkan secara aman melalui konteks meseid_admin_ctx + audit trail.

CREATE OR REPLACE FUNCTION fn_unsuspend_owner(
  p_owner_id uuid,
  p_reason text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_caller_role text;
  v_admin_id uuid;
  v_prev_reason text;
BEGIN
  v_caller_role := NULLIF(current_setting('role', true), 'none');
  IF v_caller_role IS NOT NULL AND v_caller_role <> 'meseid_admin_ctx' THEN
    RAISE EXCEPTION 'Permission denied: fn_unsuspend_owner requires admin context';
  END IF;

  v_admin_id := app_user_id();
  IF v_admin_id IS NULL THEN
    RAISE EXCEPTION 'Admin user id not set in session (app.user_id)';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM users WHERE id = v_admin_id AND role = 'admin' AND status = 'active'
  ) THEN
    RAISE EXCEPTION 'Acting user % is not an active admin', v_admin_id;
  END IF;

  SELECT suspended_reason INTO v_prev_reason
  FROM owners
  WHERE id = p_owner_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Owner % does not exist', p_owner_id;
  END IF;

  UPDATE owners
  SET status = 'active',
      suspended_reason = NULL,
      updated_at = now()
  WHERE id = p_owner_id;

  INSERT INTO admin_audit_log (admin_id, target_owner_id, action, reason, metadata)
  VALUES (
    v_admin_id,
    p_owner_id,
    'UNSUSPEND_OWNER',
    p_reason,
    jsonb_build_object('previous_suspended_reason', v_prev_reason)
  );
END;
$$;

REVOKE ALL ON FUNCTION fn_unsuspend_owner(uuid, text) FROM PUBLIC, meseid_app;
GRANT EXECUTE ON FUNCTION fn_unsuspend_owner(uuid, text) TO meseid_admin_ctx;
