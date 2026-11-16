import { Tx } from "../../db/client";
import { env } from "../../config/env";
import { decryptBytes, encryptBytes } from "../../lib/crypto";
import { createModuleLogger } from "../../logs";
import type { GoogleCalendarApiResult } from "./google-calendar.types";

const authLogger = createModuleLogger("google-calendar-auth");

export interface OwnerCalendarAuthContext {
  accessToken: string;
  calendarId: string;
}

/**
 * Mengambil access token Google aktif & calendar_id milik owner,
 * lengkap dengan refresh otomatis dan pelaporan status error yang jelas.
 */
export async function resolveOwnerCalendarAuth(
  tx: Tx,
  ownerId: string
): Promise<GoogleCalendarApiResult<OwnerCalendarAuthContext>> {
  const connRows = await tx<{
    access_token_enc: Buffer | null;
    refresh_token_enc: Buffer | null;
    token_expires_at: Date | null;
    scopes: string[];
    calendar_id: string | null;
    status: string;
  }[]>`
    SELECT access_token_enc, refresh_token_enc, token_expires_at, scopes, calendar_id, status
    FROM google_connections
    WHERE owner_id = ${ownerId}
    LIMIT 1;
  `;

  const conn = connRows[0];
  if (!conn || conn.status === "revoked") {
    return {
      ok: false,
      errorCode: "NOT_CONNECTED",
      errorMessage: "Akun Google Calendar belum terhubung atau telah dicabut.",
    };
  }

  const hasCalendarScope = conn.scopes?.some((s) => s.includes("calendar"));
  if (!hasCalendarScope) {
    return {
      ok: false,
      errorCode: "NO_SCOPE",
      errorMessage: "Izin akses Google Calendar belum diberikan.",
    };
  }

  const calendarId = conn.calendar_id?.trim() || "primary";
  const now = new Date();
  const expiry = conn.token_expires_at ? new Date(conn.token_expires_at) : null;
  const isStillValid = expiry && expiry.getTime() - now.getTime() > 120_000;

  if (isStillValid && conn.access_token_enc) {
    try {
      return {
        ok: true,
        data: { accessToken: decryptBytes(conn.access_token_enc), calendarId },
      };
    } catch (err: any) {
      authLogger.warn("Gagal mendekripsi access_token_enc, mencoba refresh", { error: err.message });
    }
  }

  if (!conn.refresh_token_enc) {
    return {
      ok: false,
      errorCode: "TOKEN_INVALID",
      errorMessage: "Token akses kedaluwarsa dan refresh token tidak tersedia. Hubungkan ulang Google.",
    };
  }

  let refreshToken: string;
  try {
    refreshToken = decryptBytes(conn.refresh_token_enc);
  } catch (err: any) {
    authLogger.error("Gagal mendekripsi refresh_token_enc", err);
    return {
      ok: false,
      errorCode: "TOKEN_INVALID",
      errorMessage: "Token enkripsi Google tidak valid.",
    };
  }

  try {
    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        refresh_token: refreshToken,
        grant_type: "refresh_token",
      }),
    });

    if (!res.ok) {
      const errorText = await res.text();
      authLogger.error(`Gagal refresh token Google: ${errorText}`);
      if (res.status === 400 || res.status === 401) {
        await tx`
          UPDATE google_connections
          SET status = 'revoked', updated_at = now()
          WHERE owner_id = ${ownerId};
        `;
      }
      return {
        ok: false,
        errorCode: "TOKEN_INVALID",
        errorMessage: "Sesi Google Calendar kedaluwarsa atau dicabut. Silakan hubungkan ulang.",
        statusCode: res.status,
      };
    }

    const tokenData = (await res.json()) as { access_token: string; expires_in: number };
    const newAccessEnc = encryptBytes(tokenData.access_token);
    const newExpiry = new Date(Date.now() + Math.max(60, (tokenData.expires_in || 3600) - 60) * 1000);

    await tx`
      UPDATE google_connections
      SET access_token_enc = ${newAccessEnc},
          token_expires_at = ${newExpiry},
          status = 'connected',
          updated_at = now()
      WHERE owner_id = ${ownerId};
    `;

    return { ok: true, data: { accessToken: tokenData.access_token, calendarId } };
  } catch (err: any) {
    authLogger.error(`Koneksi refresh token gagal: ${err.message}`, err);
    return { ok: false, errorCode: "API_ERROR", errorMessage: err.message };
  }
}

/**
 * Mencabut token OAuth Google (jika ada) dan menandai google_connections sebagai 'revoked'.
 */
export async function revokeOwnerGoogleConnection(tx: Tx, ownerId: string): Promise<void> {
  const rows = await tx<{ refresh_token_enc: Buffer | null; access_token_enc: Buffer | null }[]>`
    SELECT refresh_token_enc, access_token_enc
    FROM google_connections
    WHERE owner_id = ${ownerId}
    LIMIT 1;
  `;

  const row = rows[0];
  let tokenToRevoke: string | null = null;
  if (row?.refresh_token_enc) {
    try {
      tokenToRevoke = decryptBytes(row.refresh_token_enc);
    } catch {
      tokenToRevoke = null;
    }
  } else if (row?.access_token_enc) {
    try {
      tokenToRevoke = decryptBytes(row.access_token_enc);
    } catch {
      tokenToRevoke = null;
    }
  }

  if (tokenToRevoke) {
    try {
      await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(tokenToRevoke)}`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
      });
    } catch (err: any) {
      authLogger.warn("Gagal menghubungi endpoint revoke Google, lanjutkan revoke lokal", {
        error: err.message,
      });
    }
  }

  await tx`
    UPDATE google_connections
    SET status = 'revoked',
        access_token_enc = NULL,
        refresh_token_enc = NULL,
        token_expires_at = NULL,
        scopes = '{}',
        updated_at = now()
    WHERE owner_id = ${ownerId};
  `;
}
