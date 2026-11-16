import { Tx } from "../../../db/client";
import {
  checkTelegramBotRuntime,
  verifyTelegramBotToken,
} from "../bot.gateway.client";
import {
  resolveStoredTelegramToken,
  resolveTelegramBotId,
} from "../helpers/telegram-token.crypto";

export interface TestTelegramConnectionResult {
  success: boolean;
  healthy: boolean;
  bot?: {
    id: string;
    username: string;
    firstName: string;
  };
  error?: string;
}

/**
 * Action to test Telegram bot connection health by pinging Telegram getMe API
 * and verifying runtime presence in Bot Gateway (with automatic self-healing restore).
 */
export async function testTelegramConnectionAction(
  tx: Tx,
  ownerId: string
): Promise<TestTelegramConnectionResult> {
  const rows = await tx<{
    external_account_id: string;
    session_ref: string | null;
    credentials_enc: Uint8Array | Buffer | null;
    status: string;
  }[]>`
    SELECT external_account_id, session_ref, credentials_enc, status
    FROM channel_connections
    WHERE owner_id = ${ownerId}::uuid
      AND channel = 'telegram'
    LIMIT 1;
  `;

  if (rows.length === 0) {
    return {
      success: false,
      healthy: false,
      error: "Belum ada bot Telegram yang terhubung pada akun Anda.",
    };
  }

  const token = resolveStoredTelegramToken(rows[0]);
  if (!token) {
    return {
      success: false,
      healthy: false,
      error: "Kredensial token bot Telegram tidak valid atau belum terenkripsi.",
    };
  }

  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/getMe`);
    const data = (await res.json()) as any;

    if (!data.ok || !data.result) {
      return {
        success: false,
        healthy: false,
        error: data.description || "Bot Telegram tidak merespons atau token telah kedaluwarsa.",
      };
    }

    const botId = resolveTelegramBotId(rows[0], token) || String(data.result.id);
    if (rows[0].status === "connected") {
      const runtime = await checkTelegramBotRuntime(botId);
      if (!runtime.active) {
        const restored = await verifyTelegramBotToken(token);
        if (!restored.success) {
          return {
            success: false,
            healthy: false,
            error: `Token valid, namun Bot Gateway belum aktif: ${restored.error || runtime.error || "unreachable"}`,
          };
        }
      }
    }

    return {
      success: true,
      healthy: true,
      bot: {
        id: String(data.result.id),
        username: data.result.username || "",
        firstName: data.result.first_name || "",
      },
    };
  } catch (err: any) {
    return {
      success: false,
      healthy: false,
      error: `Gagal menghubungi server Telegram: ${err.message}`,
    };
  }
}
