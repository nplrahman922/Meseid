import { Tx } from "../../../../db/client";
import { hasCalendarScopeList } from "../../../auth/actions/verify-calendar-scope.helper";
import type { GoogleCalendarStatusPayload } from "../jadwal.types";

/**
 * Mengambil status koneksi Google Calendar milik owner termasuk validitas token dan zona waktu owner.
 */
export async function getGoogleStatusAction(
  tx: Tx,
  ownerId: string
): Promise<GoogleCalendarStatusPayload> {
  const rows = await tx<{
    scopes: string[];
    calendar_id: string | null;
    status: string;
    has_token: boolean;
    updated_at: Date;
    account_email: string | null;
    timezone: string | null;
  }[]>`
    SELECT
      gc.scopes,
      gc.calendar_id,
      gc.status,
      (gc.refresh_token_enc IS NOT NULL OR gc.access_token_enc IS NOT NULL) AS has_token,
      gc.updated_at,
      u.email::text AS account_email,
      o.timezone AS timezone
    FROM owners o
    LEFT JOIN users u ON u.id = o.user_id
    LEFT JOIN google_connections gc ON gc.owner_id = o.id
    WHERE o.id = ${ownerId}
    LIMIT 1;
  `;

  const row = rows[0];
  if (!row || !row.status) {
    return {
      connected: false,
      calendarId: "primary",
      accountEmail: row?.account_email ?? null,
      timezone: row?.timezone ?? "Asia/Jakarta",
      scopes: [],
      hasCalendarScope: false,
      lastSyncedAt: null,
    };
  }

  const scopes = Array.isArray(row.scopes) ? row.scopes : [];
  const hasCalendarScope = hasCalendarScopeList(scopes);
  const connected = row.status === "connected" && Boolean(row.has_token) && hasCalendarScope;

  return {
    connected,
    calendarId: row.calendar_id?.trim() || "primary",
    accountEmail: row.account_email ?? null,
    timezone: row.timezone ?? "Asia/Jakarta",
    scopes,
    hasCalendarScope,
    lastSyncedAt: row.updated_at ? new Date(row.updated_at).toISOString() : null,
  };
}
