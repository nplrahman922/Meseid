const TELEGRAM_BOT_TOKEN_RE = /(\d{6,15}:[A-Za-z0-9_-]{20,120})/;

export interface NormalizedTelegramTokenResult {
  token: string | null;
  botIdPrefix: string | null;
  errorMessage?: string;
  reasonCode?: string;
}

/**
 * Membersihkan input token bot Telegram dari pengguna (termasuk jika pengguna di HP
 * tidak sengaja menyalin seluruh pesan BotFather) dan memvalidasi format dasar <botId>:<secret>.
 */
export function normalizeTelegramBotTokenInput(
  rawInput: string
): NormalizedTelegramTokenResult {
  const trimmed = (rawInput || "").trim();
  if (!trimmed) {
    return {
      token: null,
      botIdPrefix: null,
      reasonCode: "EMPTY_TOKEN",
      errorMessage: "Token bot Telegram wajib diisi.",
    };
  }

  const matched = trimmed.match(TELEGRAM_BOT_TOKEN_RE);
  if (matched && matched[1]) {
    const cleanToken = matched[1];
    const botIdPrefix = cleanToken.split(":")[0] || null;
    return { token: cleanToken, botIdPrefix };
  }

  if (trimmed.startsWith("@") || /t\.me\//i.test(trimmed)) {
    return {
      token: null,
      botIdPrefix: null,
      reasonCode: "USERNAME_INSTEAD_OF_TOKEN",
      errorMessage:
        "Yang Anda masukkan adalah username/tautan bot, bukan Token API. Salin token format <angka>:<kode> dari @BotFather.",
    };
  }

  return {
    token: null,
    botIdPrefix: null,
    reasonCode: "INVALID_TOKEN_FORMAT",
    errorMessage:
      "Format token bot Telegram tidak valid. Pastikan menyalin token berformat <angka>:<kode> persis dari @BotFather (contoh: 7123456789:AAH...).",
  };
}

export function formatTelegramVerifyErrorMessage(rawError?: string): string {
  const lower = (rawError || "").toLowerCase();
  if (lower.includes("unauthorized") || lower.includes("not found")) {
    return "Token ditolak oleh Telegram (tidak valid atau sudah di-revoke). Pastikan Anda menyalin token aktif terbaru dari @BotFather.";
  }
  if (lower.includes("failed to reach telegram")) {
    return "Server sementara gagal menghubungi Telegram API. Silakan coba beberapa saat lagi.";
  }
  return rawError || "Token bot Telegram tidak valid.";
}
