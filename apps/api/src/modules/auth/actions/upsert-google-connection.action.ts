import { Tx } from "../../../db/client";
import { encryptBytes } from "../../../lib/crypto";
import type { GoogleTokens } from "../../../adapters/oauth/google";
import { evaluateGoogleScopeTransition } from "./verify-drive-scope.helper";

export interface UpsertGoogleConnectionResult {
  preservedCalendarToken: boolean;
  preservedDriveToken: boolean;
  downgradeRejected: boolean;
  missingScopes: string[];
}

/**
 * Menyimpan / memperbarui token Google OAuth milik owner secara aman (*Never Downgrade Scopes*):
 * - Login SSO biasa (tanpa scope Calendar/Drive) TIDAK menimpa token fitur yang sudah terotorisasi.
 * - Re-auth parsial yang menghilangkan izin Calendar atau `drive.file` yang sudah aktif ditolak aman (*fail-closed*).
 */
export async function upsertGoogleConnectionTokensAction(
  tx: Tx,
  ownerId: string,
  tokens?: Partial<GoogleTokens>
): Promise<UpsertGoogleConnectionResult> {
  if (!tokens?.access_token && !tokens?.refresh_token) {
    return {
      preservedCalendarToken: false,
      preservedDriveToken: false,
      downgradeRejected: false,
      missingScopes: [],
    };
  }

  const incomingScopes = tokens.scope ? tokens.scope.split(/\s+/).filter(Boolean) : [];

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

  const transition = evaluateGoogleScopeTransition({
    existingScopes: existing?.scopes,
    incomingScopes,
    hasExistingToken: Boolean(existing?.has_token),
    isExistingConnected: existing?.status === "connected",
  });

  if (transition.action === "preserve_sso") {
    return {
      preservedCalendarToken: transition.preservedCalendarToken,
      preservedDriveToken: transition.preservedDriveToken,
      downgradeRejected: false,
      missingScopes: [],
    };
  }

  if (transition.action === "reject_downgrade") {
    return {
      preservedCalendarToken: transition.preservedCalendarToken,
      preservedDriveToken: transition.preservedDriveToken,
      downgradeRejected: true,
      missingScopes: transition.missingScopes,
    };
  }

  const normalizedScopes = Array.from(new Set(incomingScopes));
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
      ${normalizedScopes},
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

  return {
    preservedCalendarToken: false,
    preservedDriveToken: false,
    downgradeRejected: false,
    missingScopes: [],
  };
}
