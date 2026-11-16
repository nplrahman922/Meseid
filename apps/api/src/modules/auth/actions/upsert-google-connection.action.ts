import { Tx } from "../../../db/client";
import { encryptBytes } from "../../../lib/crypto";
import type { GoogleTokens } from "../../../adapters/oauth/google";
import { hasCalendarScopeList } from "./verify-calendar-scope.helper";

/**
 * Menyimpan / memperbarui token Google OAuth milik owner secara aman:
 * Login SSO biasa (tanpa scope Calendar) TIDAK boleh menimpa token & refresh_token
 * milik koneksi Google Calendar yang sudah terotorisasi.
 */
export async function upsertGoogleConnectionTokensAction(
  tx: Tx,
  ownerId: string,
  tokens?: Partial<GoogleTokens>
): Promise<{ preservedCalendarToken: boolean }> {
  if (!tokens?.access_token && !tokens?.refresh_token) {
    return { preservedCalendarToken: false };
  }

  const incomingScopes = tokens.scope ? tokens.scope.split(/\s+/).filter(Boolean) : [];
  const incomingHasCalendar = hasCalendarScopeList(incomingScopes);

  const [existing] = await tx<{
    status: string;
    scopes: string[];
    has_token: boolean;
  }[]>`
    SELECT
      status,
      scopes,
      (refresh_token_enc IS NOT NULL OR access_token_enc IS NOT NULL) AS has_token
    FROM google_connections
    WHERE owner_id = ${ownerId}::uuid
    LIMIT 1;
  `;

  const existingHasCalendar =
    existing &&
    existing.status === "connected" &&
    existing.has_token &&
    hasCalendarScopeList(existing.scopes);

  if (existingHasCalendar && !incomingHasCalendar) {
    return { preservedCalendarToken: true };
  }

  const accessEnc = tokens.access_token ? encryptBytes(tokens.access_token) : null;
  const refreshEnc = tokens.refresh_token ? encryptBytes(tokens.refresh_token) : null;
  const expiresAt = tokens.expires_in
    ? new Date(Date.now() + tokens.expires_in * 1000)
    : null;

  await tx`
    INSERT INTO google_connections (
      owner_id,
      access_token_enc,
      refresh_token_enc,
      token_expires_at,
      scopes,
      calendar_id,
      status
    )
    VALUES (
      ${ownerId},
      ${accessEnc},
      ${refreshEnc},
      ${expiresAt},
      ${incomingScopes},
      'primary',
      'connected'
    )
    ON CONFLICT (owner_id) DO UPDATE
    SET access_token_enc = COALESCE(EXCLUDED.access_token_enc, google_connections.access_token_enc),
        refresh_token_enc = COALESCE(EXCLUDED.refresh_token_enc, google_connections.refresh_token_enc),
        token_expires_at = COALESCE(EXCLUDED.token_expires_at, google_connections.token_expires_at),
        scopes = CASE
          WHEN array_length(EXCLUDED.scopes, 1) > 0 THEN EXCLUDED.scopes
          ELSE google_connections.scopes
        END,
        calendar_id = COALESCE(google_connections.calendar_id, 'primary'),
        status = 'connected',
        updated_at = now();
  `;

  return { preservedCalendarToken: false };
}
