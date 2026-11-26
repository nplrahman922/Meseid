import type { Tx } from "../../db/client";
import { env } from "../../config/env";
import { decryptBytes, encryptBytes } from "../../lib/crypto";
import { createModuleLogger } from "../../logs";
import { isGoogleScopeInsufficientError } from "../../modules/auth/actions/verify-calendar-scope.helper";
import { hasDriveFileScopeList } from "../../modules/auth/actions/verify-drive-scope.helper";
import type {
  GoogleWorkspaceApiResult,
  OwnerWorkspaceAuthContext,
} from "./google-workspace.types";

const wsAuthLogger = createModuleLogger("google-workspace-auth");

/**
 * Mengambil & me-refresh access token Google Drive/Sheets (`drive.file`) milik owner secara fail-closed.
 */
export async function resolveOwnerWorkspaceAuth(
  tx: Tx,
  ownerId: string
): Promise<GoogleWorkspaceApiResult<OwnerWorkspaceAuthContext>> {
  const rows = await tx<{
    access_token_enc: Buffer | null;
    refresh_token_enc: Buffer | null;
    token_expires_at: Date | null;
    scopes: string[];
    drive_root_folder_id: string | null;
    status: string;
  }[]>`
    SELECT access_token_enc, refresh_token_enc, token_expires_at, scopes, drive_root_folder_id, status
    FROM google_connections
    WHERE owner_id = ${ownerId}::uuid
    LIMIT 1;
  `;

  const conn = rows[0];
  if (!conn || conn.status === "revoked" || conn.status !== "connected") {
    return {
      ok: false,
      errorCode: "NOT_CONNECTED",
      errorMessage: "Akun Google Drive belum terhubung atau telah dicabut.",
    };
  }

  if (!hasDriveFileScopeList(conn.scopes)) {
    return {
      ok: false,
      errorCode: "NO_SCOPE",
      errorMessage: "Izin Google Drive (drive.file) belum diberikan oleh Owner.",
    };
  }

  const now = new Date();
  const expiry = conn.token_expires_at ? new Date(conn.token_expires_at) : null;
  const isStillValid = expiry && expiry.getTime() - now.getTime() > 120_000;

  if (isStillValid && conn.access_token_enc) {
    try {
      return {
        ok: true,
        data: {
          accessToken: decryptBytes(conn.access_token_enc),
          driveRootFolderId: conn.drive_root_folder_id ?? null,
        },
      };
    } catch (err: any) {
      wsAuthLogger.warn("Gagal dekripsi access token Drive, mencoba refresh", { error: err.message });
    }
  }

  if (!conn.refresh_token_enc) {
    return {
      ok: false,
      errorCode: "TOKEN_INVALID",
      errorMessage: "Token akses Google Drive kedaluwarsa dan refresh token tidak tersedia.",
    };
  }

  let refreshToken: string;
  try {
    refreshToken = decryptBytes(conn.refresh_token_enc);
  } catch (err: any) {
    wsAuthLogger.error("Gagal dekripsi refresh token Google Drive", err);
    return { ok: false, errorCode: "TOKEN_INVALID", errorMessage: "Token enkripsi Google tidak valid." };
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
      const errText = await res.text();
      if (res.status === 400 || res.status === 401) {
        await tx`
          UPDATE google_connections SET status = 'revoked', updated_at = now()
          WHERE owner_id = ${ownerId}::uuid;
        `;
      }
      return {
        ok: false,
        errorCode: "TOKEN_INVALID",
        errorMessage: `Refresh token Google Drive gagal: ${errText.slice(0, 200)}`,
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
      WHERE owner_id = ${ownerId}::uuid;
    `;

    return {
      ok: true,
      data: {
        accessToken: tokenData.access_token,
        driveRootFolderId: conn.drive_root_folder_id ?? null,
      },
    };
  } catch (err: any) {
    wsAuthLogger.error("Koneksi refresh token Google Drive error", err);
    return { ok: false, errorCode: "API_ERROR", errorMessage: err.message };
  }
}

export function classifyWorkspaceHttpError(
  statusCode: number,
  bodyText: string
): "NO_SCOPE" | "TOKEN_INVALID" | "NOT_FOUND_OR_TRASHED" | "API_ERROR" {
  if (isGoogleScopeInsufficientError(statusCode, bodyText)) return "NO_SCOPE";
  if (statusCode === 401) return "TOKEN_INVALID";
  if (statusCode === 404) return "NOT_FOUND_OR_TRASHED";
  return "API_ERROR";
}

/**
 * Mengubah pesan error teknis / JSON Google API menjadi pesan ramah pengguna sebelum dikirim ke frontend.
 */
export function toUserFriendlyWorkspaceError(rawMessage: unknown, fallback: string): string {
  const text = typeof rawMessage === "string" ? rawMessage.trim() : "";
  if (!text) return fallback;

  if (/drive\.file|DRIVE_SCOPE|GOOGLE_NOT_CONNECTED|insufficientPermissions|ACCESS_TOKEN_SCOPE_INSUFFICIENT/i.test(text)) {
    return "Izin Google Drive belum aktif atau perlu diperbarui. Silakan hubungkan ulang Google melalui menu Kanal.";
  }
  if (/TOKEN_INVALID|invalid_grant|unauthorized|401/i.test(text)) {
    return "Sesi koneksi Google Anda telah berakhir. Silakan hubungkan ulang akun Google di menu Kanal.";
  }
  if (/NOT_FOUND_OR_TRASHED|Trash|404/i.test(text)) {
    return "Folder atau file pembukuan di Google Drive tidak ditemukan atau dipindahkan ke Sampah.";
  }
  if (text.includes("{") || text.includes("[") || /INVALID_ARGUMENT|ECONN|SQL|stack/i.test(text)) {
    return fallback;
  }
  return text;
}
