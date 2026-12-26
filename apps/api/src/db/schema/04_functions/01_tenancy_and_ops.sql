-- =============================================================================
-- 04_functions/01_tenancy_and_ops.sql
-- Channel resolution, document versioning, scheduling conflict detection,
-- operational maintenance procedures, admin suspend/unsuspend, and UU PDP erasure.
-- =============================================================================

-- 1. Channel Identity Resolution (SECURITY DEFINER with Caller Guard)
CREATE OR REPLACE FUNCTION resolve_channel_identity(
  p_channel text,
  p_external_account_id text
)
RETURNS TABLE (
  owner_id uuid,
  user_id uuid,
  business_name text,
  owner_status text,
  user_status text,
  user_role text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF current_user NOT IN ('meseid_system_ctx', 'meseid_app', 'postgres', 'meseid') THEN
    RAISE EXCEPTION 'Permission denied: resolve_channel_identity requires system context';
  END IF;

  RETURN QUERY
  SELECT
    o.id AS owner_id,
    u.id AS user_id,
    o.business_name,
    o.status AS owner_status,
    u.status AS user_status,
    u.role AS user_role
  FROM channel_connections cc
  JOIN owners o ON o.id = cc.owner_id
  JOIN users u ON u.id = o.user_id
  WHERE cc.channel = p_channel
    AND cc.external_account_id = p_external_account_id
    AND cc.status = 'connected';
END;
$$;

-- 2. Document Auto-Increment Version Number Trigger Function
CREATE OR REPLACE FUNCTION trigger_set_document_version_no()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.version_no IS NULL OR NEW.version_no <= 0 THEN
    SELECT COALESCE(MAX(version_no), 0) + 1 INTO NEW.version_no
    FROM document_versions
    WHERE document_id = NEW.document_id;
  END IF;
  RETURN NEW;
END;
$$;

-- 3. Schedule Overlap Conflict Detection (SECURITY INVOKER)
CREATE OR REPLACE FUNCTION fn_check_conflict(
  p_owner_id uuid,
  p_start timestamptz,
  p_end timestamptz
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY INVOKER
STABLE
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF current_user = 'meseid_owner_ctx' AND p_owner_id IS DISTINCT FROM app_owner_id() THEN
    RAISE EXCEPTION 'Access denied: caller does not match owner_id';
  END IF;

  RETURN EXISTS (
    SELECT 1 FROM schedules
    WHERE owner_id = p_owner_id
      AND status = 'confirmed'
      AND tstzrange(start_at, end_at, '[)') && tstzrange(p_start, p_end, '[)')
  );
END;
$$;

-- 4. Append-Only Protection for admin_audit_log
CREATE OR REPLACE FUNCTION trigger_prevent_admin_audit_log_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_table_owner oid;
BEGIN
  SELECT relowner INTO v_table_owner FROM pg_class WHERE oid = TG_RELID;
  IF pg_has_role(current_user, v_table_owner, 'MEMBER') THEN
    IF TG_OP = 'DELETE' THEN
      RETURN OLD;
    ELSE
      RETURN NEW;
    END IF;
  END IF;

  RAISE EXCEPTION 'admin_audit_log is append-only and cannot be altered or deleted.';
END;
$$;

-- 5. Maintenance Stored Procedures
CREATE OR REPLACE PROCEDURE sp_purge_old_logs(p_retention_days integer DEFAULT 30)
LANGUAGE plpgsql
AS $$
DECLARE
  v_cutoff timestamptz;
  v_batch_size integer := 5000;
  v_count integer;
BEGIN
  v_cutoff := now() - (p_retention_days || ' days')::interval;

  LOOP
    WITH to_delete AS (
      SELECT id FROM system_logs WHERE created_at < v_cutoff LIMIT v_batch_size
    )
    DELETE FROM system_logs WHERE id IN (SELECT id FROM to_delete);
    GET DIAGNOSTICS v_count = ROW_COUNT;
    COMMIT;
    EXIT WHEN v_count < v_batch_size;
  END LOOP;

  LOOP
    WITH to_delete AS (
      SELECT id FROM inbound_messages WHERE created_at < v_cutoff LIMIT v_batch_size
    )
    DELETE FROM inbound_messages WHERE id IN (SELECT id FROM to_delete);
    GET DIAGNOSTICS v_count = ROW_COUNT;
    COMMIT;
    EXIT WHEN v_count < v_batch_size;
  END LOOP;

  LOOP
    WITH to_delete AS (
      SELECT id FROM chat_logs WHERE created_at < v_cutoff LIMIT v_batch_size
    )
    DELETE FROM chat_logs WHERE id IN (SELECT id FROM to_delete);
    GET DIAGNOSTICS v_count = ROW_COUNT;
    COMMIT;
    EXIT WHEN v_count < v_batch_size;
  END LOOP;
END;
$$;

CREATE OR REPLACE PROCEDURE sp_expire_pending_actions()
LANGUAGE plpgsql
AS $$
BEGIN
  UPDATE pending_actions
  SET status = 'expired', updated_at = now()
  WHERE status = 'pending' AND expires_at < now();
END;
$$;

-- 6. Admin Suspend & Unsuspend Owner (SECURITY DEFINER + Audit Trail)
CREATE OR REPLACE FUNCTION fn_suspend_owner(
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
BEGIN
  v_caller_role := NULLIF(current_setting('role', true), 'none');
  IF v_caller_role IS NOT NULL AND v_caller_role <> 'meseid_admin_ctx' THEN
    RAISE EXCEPTION 'Permission denied: fn_suspend_owner requires admin context';
  END IF;

  v_admin_id := app_user_id();
  IF v_admin_id IS NULL THEN
    RAISE EXCEPTION 'Admin user id not set in session (app.user_id)';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM users WHERE id = v_admin_id AND role = 'admin' AND status = 'active') THEN
    RAISE EXCEPTION 'Acting user % is not an active admin', v_admin_id;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM owners WHERE id = p_owner_id) THEN
    RAISE EXCEPTION 'Owner % does not exist', p_owner_id;
  END IF;

  UPDATE owners
  SET status = 'suspended',
      suspended_reason = p_reason,
      updated_at = now()
  WHERE id = p_owner_id;

  INSERT INTO admin_audit_log (admin_id, target_owner_id, action, reason)
  VALUES (v_admin_id, p_owner_id, 'SUSPEND_OWNER', p_reason);
END;
$$;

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

  IF NOT EXISTS (SELECT 1 FROM users WHERE id = v_admin_id AND role = 'admin' AND status = 'active') THEN
    RAISE EXCEPTION 'Acting user % is not an active admin', v_admin_id;
  END IF;

  SELECT suspended_reason INTO v_prev_reason FROM owners WHERE id = p_owner_id;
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

-- 7. Canonical UU PDP No. 27/2022 Tenant Erasure
CREATE OR REPLACE FUNCTION delete_owner_data(target_owner_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_user_id uuid;
  v_caller_role text;
BEGIN
  v_caller_role := NULLIF(current_setting('role', true), 'none');

  IF v_caller_role = 'meseid_admin_ctx' THEN
    RAISE EXCEPTION 'Permission denied: admin context cannot execute delete_owner_data';
  END IF;

  IF v_caller_role = 'meseid_owner_ctx' THEN
    IF target_owner_id IS DISTINCT FROM app_owner_id() THEN
      RAISE EXCEPTION 'Permission denied: owner can only erase their own data';
    END IF;
  END IF;

  SELECT user_id INTO v_user_id FROM owners WHERE id = target_owner_id;
  IF v_user_id IS NULL AND NOT EXISTS (SELECT 1 FROM owners WHERE id = target_owner_id) THEN
    RETURN;
  END IF;

  DELETE FROM audit_log WHERE owner_id = target_owner_id;
  DELETE FROM owners WHERE id = target_owner_id;

  IF v_user_id IS NOT NULL THEN
    DELETE FROM users WHERE id = v_user_id;
  END IF;
END;
$$;
