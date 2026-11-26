-- Migration 058: Izinkan meseid_admin_ctx membaca metadata non-rahasia google_connections
-- DILARANG meng-grant access_token_enc atau refresh_token_enc (Zero-Knowledge Boundary).

GRANT SELECT (id, owner_id, status, scopes, updated_at)
  ON google_connections TO meseid_admin_ctx;

DROP POLICY IF EXISTS admin_ctx_google_connections_metadata ON google_connections;
CREATE POLICY admin_ctx_google_connections_metadata
  ON google_connections
  FOR SELECT
  TO meseid_admin_ctx
  USING (true);
