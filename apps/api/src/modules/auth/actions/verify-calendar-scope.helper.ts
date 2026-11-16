import { Tx, withSystemContext } from "../../../db/client";

const CALENDAR_SCOPE_PREFIX = "https://www.googleapis.com/auth/calendar";

/**
 * Memeriksa apakah daftar scope OAuth mencakup izin Google Calendar.
 */
export function hasCalendarScopeList(scopes?: string[] | null): boolean {
  if (!Array.isArray(scopes)) return false;
  return scopes.some(
    (s) => s === CALENDAR_SCOPE_PREFIX || s === `${CALENDAR_SCOPE_PREFIX}.events` || s.includes("calendar")
  );
}

/**
 * Mendeteksi respons error 403 ACCESS_TOKEN_SCOPE_INSUFFICIENT dari Google Calendar API.
 */
export function isGoogleScopeInsufficientError(statusCode: number, bodyText: string): boolean {
  if (statusCode !== 403) return false;
  return (
    bodyText.includes("ACCESS_TOKEN_SCOPE_INSUFFICIENT") ||
    bodyText.includes("insufficientPermissions") ||
    bodyText.includes("insufficient authentication scopes")
  );
}

/**
 * Mengklasifikasikan error HTTP dari Google Calendar API ke errorCode internal yang akurat.
 */
export function classifyGoogleCalendarHttpError(
  statusCode: number,
  bodyText: string
): "NO_SCOPE" | "TOKEN_INVALID" | "API_ERROR" {
  if (isGoogleScopeInsufficientError(statusCode, bodyText)) return "NO_SCOPE";
  if (statusCode === 401) return "TOKEN_INVALID";
  return "API_ERROR";
}

/**
 * Menghapus klaim scope Calendar basi dari google_connections saat Google menolak token aktif
 * dengan 403 ACCESS_TOKEN_SCOPE_INSUFFICIENT. Menggunakan `tx` aktif jika tersedia agar tidak
 * menyebabkan self-deadlock dengan UPDATE refresh token di transaksi yang sama.
 */
export async function stripStaleCalendarScopes(ownerId: string, tx?: Tx): Promise<void> {
  const exec = async (q: Tx) => {
    await q`
      UPDATE google_connections
      SET scopes = COALESCE(
            ARRAY(SELECT s FROM unnest(scopes) AS s WHERE s NOT ILIKE '%calendar%'),
            '{}'::text[]
          ),
          updated_at = now()
      WHERE owner_id = ${ownerId}::uuid;
    `;
  };

  if (tx) {
    await exec(tx);
  } else {
    await withSystemContext(exec);
  }
}
