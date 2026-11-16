import type { Tx } from "../../../db/client";
import {
  resolveStoredTelegramToken,
  resolveTelegramBotId,
} from "../helpers/telegram-token.crypto";

export interface ActiveTelegramChannelItem {
  ownerId: string;
  botId: string;
  token: string;
  sessionRef: string;
}

export interface ActiveWhatsAppChannelItem {
  ownerId: string;
  sessionId: string;
  externalAccountId: string;
}

export interface ActiveChannelsResult {
  telegram: ActiveTelegramChannelItem[];
  whatsapp: ActiveWhatsAppChannelItem[];
}

interface RawActiveChannelRow {
  owner_id: string;
  channel: "whatsapp" | "telegram";
  external_account_id: string;
  session_ref: string | null;
  credentials_enc: Uint8Array | Buffer | null;
}

/**
 * Mengambil seluruh koneksi bot produksi yang berstatus 'connected' pada tenant aktif.
 * Kredensial wajib berasal dari PostgreSQL dan terikat mutlak pada owner_id (tanpa fallback default).
 */
export async function listActiveChannelsAction(
  tx: Tx,
  channelFilter?: "whatsapp" | "telegram"
): Promise<ActiveChannelsResult> {
  const rows = await tx<RawActiveChannelRow[]>`
    SELECT
      cc.owner_id,
      cc.channel,
      cc.external_account_id,
      cc.session_ref,
      cc.credentials_enc
    FROM channel_connections cc
    JOIN owners o ON o.id = cc.owner_id
    WHERE cc.status = 'connected'
      AND o.status = 'active'
      ${channelFilter ? tx`AND cc.channel = ${channelFilter}` : tx``}
    ORDER BY cc.updated_at DESC;
  `;

  const telegram: ActiveTelegramChannelItem[] = [];
  const whatsapp: ActiveWhatsAppChannelItem[] = [];
  const seenTgBots = new Set<string>();
  const seenWaSessions = new Set<string>();

  for (const row of rows) {
    if (row.channel === "telegram") {
      const token = resolveStoredTelegramToken(row);
      const botId = resolveTelegramBotId(row, token);
      if (!token || !botId || seenTgBots.has(botId)) {
        continue;
      }
      seenTgBots.add(botId);
      telegram.push({
        ownerId: row.owner_id,
        botId,
        token,
        sessionRef: row.session_ref || `session_tg_${botId}`,
      });
      continue;
    }

    // Mode Produksi Murni (AGENTS.md): sesi WhatsApp wajib format owner_<owner_id>, tolak 'default'
    const expectedSessionId = `owner_${row.owner_id.replace(/-/g, "_")}`;
    if (
      row.session_ref &&
      row.session_ref !== expectedSessionId
    ) {
      continue;
    }
    if (seenWaSessions.has(expectedSessionId)) {
      continue;
    }
    seenWaSessions.add(expectedSessionId);
    whatsapp.push({
      ownerId: row.owner_id,
      sessionId: expectedSessionId,
      externalAccountId: row.external_account_id,
    });
  }

  return { telegram, whatsapp };
}
