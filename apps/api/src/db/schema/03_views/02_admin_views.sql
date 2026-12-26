-- =============================================================================
-- 03_views/02_admin_views.sql
-- Zero-knowledge admin telemetry & owner metadata views (security_invoker).
-- =============================================================================

-- 1. Admin Owners Metadata View
CREATE OR REPLACE VIEW v_admin_owners WITH (security_invoker = true) AS
SELECT
  o.id AS owner_id,
  o.business_name,
  o.business_type,
  o.timezone,
  o.status AS owner_status,
  o.suspended_reason,
  o.created_at AS owner_created_at,
  s.status AS subscription_status,
  p.name AS plan_name,
  COALESCE(cc.channel_count, 0) AS total_channels
FROM owners o
LEFT JOIN subscriptions s ON s.owner_id = o.id
LEFT JOIN plans p ON p.id = s.plan_id
LEFT JOIN (
  SELECT owner_id, COUNT(id) AS channel_count
  FROM channel_connections
  GROUP BY owner_id
) cc ON cc.owner_id = o.id;

-- 2. Admin Token Usage Telemetry View (No prompt or response text)
CREATE OR REPLACE VIEW v_admin_token_usage WITH (security_invoker = true) AS
SELECT
  tul.owner_id,
  o.business_name,
  tul.model,
  tul.feature,
  COUNT(tul.id) AS total_calls,
  SUM(tul.input_tokens) AS total_input_tokens,
  SUM(tul.output_tokens) AS total_output_tokens,
  SUM(tul.total_tokens) AS total_tokens,
  SUM(tul.cost_estimate) AS total_cost_estimate,
  ROUND(AVG(tul.latency_ms), 2) AS avg_latency_ms
FROM token_usage_logs tul
JOIN owners o ON o.id = tul.owner_id
GROUP BY tul.owner_id, o.business_name, tul.model, tul.feature;

-- 3. Admin System Health View (Last 24h operational logs)
CREATE OR REPLACE VIEW v_admin_system_health WITH (security_invoker = true) AS
SELECT
  sl.component,
  sl.level,
  COUNT(sl.id) AS error_count,
  MAX(sl.created_at) AS last_occurred_at
FROM system_logs sl
WHERE sl.created_at >= now() - interval '24 hours'
GROUP BY sl.component, sl.level;
