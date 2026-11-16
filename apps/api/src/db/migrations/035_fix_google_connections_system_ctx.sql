-- Migration: 035_fix_google_connections_system_ctx.sql
-- Description: Izinkan meseid_system_ctx membaca & memperbarui token google_connections untuk worker background sync.

GRANT SELECT, UPDATE ON google_connections TO meseid_system_ctx;

DROP POLICY IF EXISTS system_ctx_google_connections_select ON google_connections;
CREATE POLICY system_ctx_google_connections_select ON google_connections
  FOR SELECT TO meseid_system_ctx
  USING (true);

DROP POLICY IF EXISTS system_ctx_google_connections_update ON google_connections;
CREATE POLICY system_ctx_google_connections_update ON google_connections
  FOR UPDATE TO meseid_system_ctx
  USING (true)
  WITH CHECK (true);
