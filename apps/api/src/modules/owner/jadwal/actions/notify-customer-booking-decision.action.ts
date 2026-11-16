import { Tx } from "../../../../db/client";
import { createModuleLogger } from "../../../../logs";
import { formatIndoDateRange } from "../../../chat/pipeline/schedule-format.util";
import { normalizeOwnerTimezone } from "../../../chat/pipeline/schedule-timezone.util";
import { normalizeCustomerBookingConfig } from "./get-booking-settings.action";
import { sendBotChannelMessageAction } from "./send-bot-channel-message.action";
import type { BookingRecord } from "../jadwal.types";

const decisionLogger = createModuleLogger("booking-decision-notifier");

export interface BookingDecisionContext {
  shouldNotify: boolean;
  channel?: "whatsapp" | "telegram";
  recipientId: string;
  sessionId?: string | null;
  botId?: string | null;
  message: string;
}

/**
 * Menyiapkan payload notifikasi WhatsApp/Telegram ke pelanggan saat booking disetujui atau ditolak.
 */
export async function prepareCustomerBookingDecisionContext(
  tx: Tx,
  ownerId: string,
  booking: BookingRecord,
  action: "approve" | "reject",
  notes?: string
): Promise<BookingDecisionContext> {
  if (!booking.customer_phone || booking.customer_phone === "-") {
    return { shouldNotify: false, recipientId: "", message: "" };
  }

  const [cfgRow] = await tx<{ customer_booking_config: any }[]>`
    SELECT customer_booking_config
    FROM bot_configs
    WHERE owner_id = ${ownerId}::uuid
    LIMIT 1;
  `;
  const cfg = normalizeCustomerBookingConfig(cfgRow?.customer_booking_config);
  if (!cfg.notify_customer_on_decision) {
    return { shouldNotify: false, recipientId: "", message: "" };
  }

  const [ownerRow] = await tx<{ timezone: string | null; business_name: string }[]>`
    SELECT timezone, business_name FROM owners WHERE id = ${ownerId}::uuid LIMIT 1;
  `;
  const tz = normalizeOwnerTimezone(ownerRow?.timezone);
  const businessName = ownerRow?.business_name || "Toko Kami";

  const recentConv = await tx<{ channel: "whatsapp" | "telegram" }[]>`
    SELECT channel
    FROM conversation_messages
    WHERE owner_id = ${ownerId}::uuid AND sender_id = ${booking.customer_phone}
    ORDER BY seq DESC
    LIMIT 1;
  `;

  const channels = await tx<{
    channel: "whatsapp" | "telegram";
    external_account_id: string;
    session_ref: string | null;
  }[]>`
    SELECT channel, external_account_id, session_ref
    FROM channel_connections
    WHERE owner_id = ${ownerId}::uuid AND status = 'connected';
  `;
  if (channels.length === 0) {
    return { shouldNotify: false, recipientId: "", message: "" };
  }

  const preferredChannel = recentConv[0]?.channel;
  const conn =
    (preferredChannel && channels.find((c) => c.channel === preferredChannel)) ||
    channels.find((c) => c.channel === "whatsapp") ||
    channels[0]!;

  const rangeStr = formatIndoDateRange(
    new Date(booking.requested_start_at).toISOString(),
    new Date(booking.requested_end_at).toISOString(),
    tz
  );
  const noteSuffix = notes?.trim() ? `\nCatatan: ${notes.trim()}` : "";

  const message =
    action === "approve"
      ? `Halo kak ${booking.customer_name}! Kabar baik 🎉\nPermintaan janji temu kakak di *${businessName}* telah *DISETUJUI*:\n• Layanan: ${booking.service_name}\n• Waktu: ${rangeStr}${noteSuffix}\n\nKami tunggu kehadirannya ya kak. Terima kasih! 🙏`
      : `Halo kak ${booking.customer_name}. Mohon maaf 🙏\nUntuk permintaan janji temu *${booking.service_name}* pada *${rangeStr}* di *${businessName}* saat ini belum dapat kami penuhi.${noteSuffix}\n\nKakak bisa ajukan hari/jam alternatif dengan membalas pesan ini ya.`;

  return {
    shouldNotify: true,
    channel: conn.channel,
    recipientId: booking.customer_phone,
    sessionId:
      conn.channel === "whatsapp"
        ? conn.session_ref?.trim() || `owner_${ownerId.replace(/-/g, "_")}`
        : null,
    botId: conn.channel === "telegram" ? conn.external_account_id : null,
    message,
  };
}

/**
 * Mengirim notifikasi keputusan booking ke pelanggan secara best-effort setelah transaksi DB selesai.
 */
export async function dispatchCustomerBookingDecisionNotification(
  ctx: BookingDecisionContext,
  fetchFn?: typeof fetch
): Promise<{ sent: boolean; reason?: string }> {
  if (!ctx.shouldNotify || !ctx.channel) {
    return { sent: false, reason: "disabled_or_unavailable" };
  }

  try {
    await sendBotChannelMessageAction({
      channel: ctx.channel,
      recipientId: ctx.recipientId,
      sessionId: ctx.sessionId,
      botId: ctx.botId,
      message: ctx.message,
      fetchFn,
    });
    return { sent: true };
  } catch (err: any) {
    decisionLogger.warn("Gagal mengirim notifikasi keputusan booking ke pelanggan", {
      error: err?.message,
      channel: ctx.channel,
    });
    return { sent: false, reason: err?.message || "send_failed" };
  }
}
