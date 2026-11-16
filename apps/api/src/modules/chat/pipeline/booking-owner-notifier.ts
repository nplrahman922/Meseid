import { withSystemContext, type Tx } from "../../../db/client";
import { createModuleLogger } from "../../../logs";
import { normalizeCustomerBookingConfig } from "../../owner/jadwal/actions/get-booking-settings.action";
import { resolveReminderTargetsAction } from "../../owner/jadwal/actions/resolve-reminder-targets.action";
import { sendBotChannelMessageAction } from "../../owner/jadwal/actions/send-bot-channel-message.action";
import type { CustomerBookingConfig } from "../../owner/jadwal/jadwal.types";
import { resolveOwnerSalutation } from "./owner-salutation.resolver";
import { formatIndoDateRange } from "./schedule-format.util";
import type { ChannelOwnerResolution } from "./owner-resolver";

const notifierLogger = createModuleLogger("booking-owner-notifier");

export interface BookingNotificationPayload {
  customerName: string;
  customerPhone: string;
  serviceName: string;
  startAt: string;
  endAt: string;
  rawMessage: string;
  sourceChannel: "whatsapp" | "telegram";
}

export interface NotifyNewBookingParams {
  owner: ChannelOwnerResolution;
  booking: BookingNotificationPayload;
  bookingConfig?: CustomerBookingConfig;
  txRunner?: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  fetchFn?: typeof fetch;
}

/**
 * Membangun teks notifikasi bot asisten untuk dikirim ke WhatsApp/Telegram Owner
 * ketika pelanggan mengajukan permintaan booking jadwal temu baru.
 */
export function buildOwnerBookingNotificationText(
  owner: ChannelOwnerResolution,
  booking: BookingNotificationPayload
): string {
  const salutation = resolveOwnerSalutation({
    assistantPersonaPrompt: owner.assistant_persona_prompt,
    ownerName: owner.owner_name,
  });
  const tz = owner.owner_timezone || "Asia/Jakarta";
  const rangeStr = formatIndoDateRange(booking.startAt, booking.endAt, tz);

  // Pisahkan bagian hari & tanggal vs rentang jam jika formatIndoDateRange memakai koma pemisah waktu
  const lastCommaIdx = rangeStr.lastIndexOf(",");
  const datePart = lastCommaIdx > 0 ? rangeStr.slice(0, lastCommaIdx).trim() : rangeStr;
  const timePart = lastCommaIdx > 0 ? rangeStr.slice(lastCommaIdx + 1).trim() : "-";
  const channelLabel = booking.sourceChannel === "telegram" ? "Telegram" : "WhatsApp";
  const noteSnippet = booking.rawMessage.trim().slice(0, 180);

  return (
    `📅 *Permintaan Booking Jadwal Baru*\n\n` +
    `Halo ${salutation}! Ada tamu/pelanggan yang ingin membooking jadwal temu di *${owner.business_name}* (via ${channelLabel}):\n` +
    `• *Pemesan:* ${booking.customerName}\n` +
    `• *Kontak:* ${booking.customerPhone}\n` +
    `• *Agenda/Layanan:* ${booking.serviceName}\n` +
    `• *Hari & Tanggal:* ${datePart}\n` +
    `• *Jam:* ${timePart}\n` +
    `• *Pesan:* "${noteSnippet}"\n\n` +
    `Silakan tinjau, setujui, atau usulkan waktu lain melalui halaman *Jadwal → Permintaan dari Pembeli* di dashboard web.`
  );
}

export class BookingOwnerNotifier {
  /**
   * Mengirim notifikasi booking baru ke Owner secara fail-closed dan best-effort
   * (kegagalan kirim notif tidak boleh membatalkan pencatatan booking di database).
   */
  static async notifyNewBooking(
    params: NotifyNewBookingParams
  ): Promise<{ sentCount: number; skippedReason?: string }> {
    const cfg =
      params.bookingConfig || normalizeCustomerBookingConfig(params.owner.customer_booking_config);

    if (!cfg.enabled || !cfg.notify_owner) {
      return { sentCount: 0, skippedReason: "notify_disabled" };
    }

    try {
      const runTx = params.txRunner || withSystemContext;
      const targetsRes = await runTx(async (tx) => {
        return await resolveReminderTargetsAction(
          tx,
          params.owner.owner_id,
          cfg.notify_channel,
          cfg.custom_recipient
        );
      });

      if (targetsRes.targets.length === 0) {
        notifierLogger.warn(
          "Notifikasi booking baru ke owner dilewati: kanal/nomor WhatsApp atau Telegram owner belum siap (fail-closed).",
          { ownerId: params.owner.owner_id, notifyChannel: cfg.notify_channel }
        );
        return { sentCount: 0, skippedReason: "no_connected_owner_target" };
      }

      const text = buildOwnerBookingNotificationText(params.owner, params.booking);
      let sentCount = 0;

      for (const target of targetsRes.targets) {
        try {
          await sendBotChannelMessageAction({
            channel: target.channel,
            recipientId: target.recipient,
            sessionId: target.sessionId,
            botId: target.botId,
            message: text,
            fetchFn: params.fetchFn,
          });
          sentCount++;
        } catch (err: any) {
          notifierLogger.warn("Gagal mengirim notifikasi booking baru ke target owner", {
            ownerId: params.owner.owner_id,
            channel: target.channel,
            error: err?.message,
          });
        }
      }

      return { sentCount };
    } catch (err: any) {
      notifierLogger.warn("Error saat memproses notifikasi booking ke owner", {
        ownerId: params.owner.owner_id,
        error: err?.message,
      });
      return { sentCount: 0, skippedReason: err?.message || "unexpected_error" };
    }
  }
}
