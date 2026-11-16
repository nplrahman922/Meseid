import { decryptBytes } from "../../../lib/crypto";

export interface TelegramChannelCredentialRow {
  credentials_enc?: Uint8Array | Buffer | null;
  external_account_id?: string | null;
  session_ref?: string | null;
}

/**
 * Mengambil token bot Telegram dari credentials_enc (AES-256-GCM),
 * dengan fallback aman ke external_account_id jika data lama belum terenkripsi.
 */
export function resolveStoredTelegramToken(
  row: TelegramChannelCredentialRow
): string | null {
  if (row.credentials_enc && row.credentials_enc.length > 0) {
    try {
      const decrypted = decryptBytes(row.credentials_enc).trim();
      if (decrypted.includes(":")) {
        return decrypted;
      }
    } catch {
      // Lanjutkan ke fallback jika dekripsi gagal (mis. data dummy seed non-GCM)
    }
  }

  const ext = row.external_account_id?.trim() || "";
  if (ext.includes(":")) {
    return ext;
  }

  return null;
}

/**
 * Mengekstrak Bot ID numerik Telegram dari session_ref, token, atau external_account_id.
 */
export function resolveTelegramBotId(
  row: TelegramChannelCredentialRow,
  resolvedToken?: string | null
): string | null {
  if (row.session_ref?.startsWith("session_tg_")) {
    const candidate = row.session_ref.replace("session_tg_", "").trim();
    if (/^\d+$/.test(candidate)) {
      return candidate;
    }
  }

  if (resolvedToken && resolvedToken.includes(":")) {
    const botIdPart = resolvedToken.split(":")[0].trim();
    if (/^\d+$/.test(botIdPart)) {
      return botIdPart;
    }
  }

  const ext = row.external_account_id?.trim() || "";
  if (/^\d+$/.test(ext)) {
    return ext;
  }
  if (ext.includes(":")) {
    const botIdPart = ext.split(":")[0].trim();
    if (/^\d+$/.test(botIdPart)) {
      return botIdPart;
    }
  }

  return null;
}

/**
 * Membentuk tampilan masked token Telegram untuk dashboard UI.
 */
export function maskTelegramToken(
  botId: string | null,
  token: string | null
): string {
  if (token && token.includes(":")) {
    const [idPart, secretPart] = token.split(":");
    return `${idPart}:${secretPart.slice(0, 4)}••••••••••••••••••••`;
  }
  if (botId) {
    return `${botId}:••••••••••••••••••••`;
  }
  return "••••••••••••••••••••";
}
