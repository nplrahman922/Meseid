import { env } from "../../../../config/env";

export interface SendBotChannelMessageParams {
  channel: "whatsapp" | "telegram";
  recipientId: string;
  message: string;
  sessionId?: string | null;
  botId?: string | null;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}

/**
 * Mengirim pesan proaktif via Bot Gateway dengan penegakan aturan fail-closed AGENTS.md:
 * sesi WhatsApp wajib terikat owner_<id> / session_ref dan dilarang keras memakai "default".
 */
export async function sendBotChannelMessageAction(
  params: SendBotChannelMessageParams
): Promise<void> {
  const recipient = params.recipientId?.trim();
  if (!recipient || recipient === "-") {
    throw new Error("Nomor atau ID penerima pesan tidak valid.");
  }

  let bodyPayload: Record<string, string>;
  if (params.channel === "telegram") {
    const botId = params.botId?.trim();
    if (!botId) {
      throw new Error("Bot ID Telegram belum tersedia (fail-closed).");
    }
    bodyPayload = {
      channel: "telegram",
      bot_id: botId,
      recipient_id: recipient,
      message: params.message,
    };
  } else {
    const sessionId = params.sessionId?.trim();
    if (!sessionId || sessionId.toLowerCase() === "default") {
      throw new Error("Sesi WhatsApp wajib terikat pada identitas tenant (dilarang 'default').");
    }
    bodyPayload = {
      channel: "whatsapp",
      session_id: sessionId,
      recipient_id: recipient,
      message: params.message,
    };
  }

  const doFetch = params.fetchFn || fetch;
  const res = await doFetch(`${env.BOT_INTERNAL_URL}/send`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-internal-secret": env.INTERNAL_API_SECRET,
    },
    body: JSON.stringify(bodyPayload),
    signal: AbortSignal.timeout(params.timeoutMs ?? 5000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Bot Gateway HTTP ${res.status}: ${errText || "gagal mengirim pesan"}`);
  }
}
