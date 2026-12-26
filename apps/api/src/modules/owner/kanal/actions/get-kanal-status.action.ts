import { Tx, withSystemContext } from "../../../../db/client";
import { checkChannelConflict } from "../../../bot/actions/check-channel-conflict.action";
import { getWhatsappStatus } from "../../../bot/bot.gateway.client";
import {
  maskTelegramToken,
  resolveStoredTelegramToken,
  resolveTelegramBotId,
} from "../../../bot/helpers/telegram-token.crypto";

export interface KanalStatusResult {
  businessName: string;
  whatsapp: {
    status: "connected" | "disconnected" | "connecting" | "qr_ready" | "conflict";
    phoneNumber: string | null;
    qr: string | null;
    conflictReason?: string | null;
  };
  telegram: {
    status: "connected" | "disconnected";
    botId: string | null;
    botUsername: string | null;
    tokenMasked: string | null;
  };
  ownerPhone: string | null;
  ownerPhoneVerified: boolean;
}

/**
 * Aggregates live connection statuses for WhatsApp and Telegram,
 * along with owner personal contact verification status for the Kanal dashboard.
 */
export async function getKanalStatusAction(
  tx: Tx,
  ownerId: string
): Promise<KanalStatusResult> {
  // 1. Fetch owner record
  const ownerRows = await tx<{ business_name: string; phone: string | null }[]>`
    SELECT business_name, phone
    FROM owners
    WHERE id = ${ownerId}::uuid
    LIMIT 1;
  `;
  const businessName = ownerRows[0]?.business_name || "Bisnis Saya";
  const ownerPhone = ownerRows[0]?.phone || null;

  // 2. Fetch channel connections
  const connections = await tx<{
    channel: string;
    external_account_id: string;
    status: string;
    session_ref: string | null;
    credentials_enc: Uint8Array | Buffer | null;
  }[]>`
    SELECT channel, external_account_id, status, session_ref, credentials_enc
    FROM channel_connections
    WHERE owner_id = ${ownerId}::uuid;
  `;

  const waConn = connections.find((c) => c.channel === "whatsapp");
  const tgConn = connections.find((c) => c.channel === "telegram");

  // 3. Query real-time WhatsApp status from Bot Gateway
  const defaultWaSessionId = `owner_${ownerId.replace(/-/g, "_")}`;
  const targetWaSession = waConn?.session_ref || defaultWaSessionId;
  const liveWa = await getWhatsappStatus(targetWaSession);

  let waStatus: "connected" | "disconnected" | "connecting" | "qr_ready" | "conflict" = "disconnected";
  if (liveWa.status === "open") {
    waStatus = "connected";
    // Self-healing: jika live gateway sudah 'open' tetapi status DB masih 'disconnected' atau nomor berubah,
    // sinkronkan kembali agar pesan masuk owner/grup tidak tertolak oleh OwnerResolver.
    const cleanLivePhone = (liveWa.phoneNumber || "").replace(/[^0-9]/g, "");
    if (
      cleanLivePhone &&
      (!waConn || waConn.status !== "connected" || waConn.external_account_id !== cleanLivePhone)
    ) {
      await withSystemContext((sysTx) =>
        checkChannelConflict(sysTx, "whatsapp", cleanLivePhone, targetWaSession, ownerId)
      ).catch(() => {});
    }
  } else if (liveWa.status === "conflict") {
    waStatus = "conflict";
  } else if (liveWa.status === "qr_ready") {
    waStatus = "qr_ready";
  } else if (liveWa.status === "connecting") {
    waStatus = "connecting";
  } else if (liveWa.status === "logged_out" || liveWa.status === "close") {
    waStatus = "disconnected";
    // Self-healing: jika live status gateway menyatakan sesi sudah mati/logged out
    // namun status database masih 'connected', segera sinkronkan DB menjadi 'disconnected'
    if (waConn && waConn.status === "connected") {
      await tx`
        UPDATE channel_connections
        SET status = 'disconnected', updated_at = now()
        WHERE owner_id = ${ownerId}::uuid
          AND channel = 'whatsapp';
      `;
    }
  } else if (waConn && waConn.status === "connected") {
    waStatus = "connected";
  }

  // 4. Resolve Telegram connection details
  let tgStatus: "connected" | "disconnected" = "disconnected";
  let tgBotId: string | null = null;
  let tgBotUsername: string | null = null;
  let tgTokenMasked: string | null = null;

  if (tgConn && tgConn.status === "connected") {
    tgStatus = "connected";
    const rawToken = resolveStoredTelegramToken(tgConn);
    tgBotId = resolveTelegramBotId(tgConn, rawToken);
    tgTokenMasked = maskTelegramToken(tgBotId, rawToken);

    if (rawToken) {
      try {
        const res = await fetch(`https://api.telegram.org/bot${rawToken}/getMe`, {
          signal: AbortSignal.timeout(1500),
        });
        const tgData = (await res.json()) as any;
        if (tgData?.ok && tgData?.result?.username) {
          tgBotUsername = `@${tgData.result.username}`;
        }
      } catch {
        // Abaikan jika timeout atau offline
      }
    }
  }

  return {
    businessName,
    whatsapp: {
      status: waStatus,
      phoneNumber: liveWa.phoneNumber || waConn?.external_account_id || null,
      qr: liveWa.qr,
      conflictReason: liveWa.conflictReason,
    },
    telegram: {
      status: tgStatus,
      botId: tgBotId,
      botUsername: tgBotUsername,
      tokenMasked: tgTokenMasked,
    },
    ownerPhone,
    ownerPhoneVerified: Boolean(ownerPhone),
  };
}
