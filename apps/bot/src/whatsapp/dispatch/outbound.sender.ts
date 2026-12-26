import { whatsAppView } from '../views/whatsapp.view';
import { whatsappLogger } from '../../logs';
import { sessionRegistry } from '../session/session.registry';
import { JidPhoneResolver } from '../resolvers/jid-phone.resolver';
import type { OutboundMessagePayload, OutboundApiResponse } from '../models/types';

export class OutboundSender {
  private static wakeupHandler?: (sessionId: string) => void;

  static registerWakeupHandler(handler: (sessionId: string) => void): void {
    OutboundSender.wakeupHandler = handler;
  }

  /**
   * Mengirimkan pesan outbound dari Backend API ke nomor WhatsApp tujuan melalui Baileys socket.
   */
  static async sendMessage(payload: OutboundMessagePayload): Promise<OutboundApiResponse> {
    const sessionKey = payload.session_id || payload.bot_id;
    const entry = sessionRegistry.get(sessionKey);

    if (!entry) {
      const logMsg = sessionKey
        ? `Sesi WhatsApp '${sessionKey}' tidak ditemukan di pool aktif.`
        : 'Tidak ada sesi WhatsApp yang aktif untuk mengirim pesan.';
      whatsappLogger.error(`[Outbound Error] ${logMsg}`, undefined, {
        action: 'send_message_failed',
        sessionId: sessionKey,
      });
      return { success: false, error: 'Sesi WhatsApp tidak ditemukan di pool aktif.' };
    }

    if (entry.status !== 'open') {
      const canSelfHeal =
        entry.status === 'close' &&
        !entry.isDestroyed &&
        Boolean(entry.isRegistered || entry.phoneNumber || entry.sock?.user?.id);
      if (canSelfHeal && OutboundSender.wakeupHandler) {
        try {
          OutboundSender.wakeupHandler(entry.sessionId);
        } catch {
          // Non-blocking wakeup hook
        }
      }

      whatsappLogger.warn(
        `[Outbound Warning] Sesi WhatsApp '${entry.sessionId}' belum terhubung (status: ${entry.status}).`,
        {
          action: 'send_message_not_ready',
          sessionId: entry.sessionId,
        }
      );
      return { success: false, error: 'Sesi WhatsApp belum terhubung.' };
    }

    try {
      const recipientJid = await JidPhoneResolver.resolveOutboundRecipient(
        entry.sock,
        payload.recipient_id
      );

      const formattedMessage = whatsAppView.formatReplyWithActions(
        payload.message,
        payload.options?.action_buttons
      );

      const sent = await entry.sock.sendMessage(recipientJid, {
        text: formattedMessage,
      });

      const messageId = sent?.key?.id ?? undefined;

      whatsappLogger.info(`Pesan outbound WhatsApp terkirim ke ${recipientJid}`, {
        action: 'send_message_success',
        sessionId: entry.sessionId,
        recipientJid,
        messageId,
      });

      return {
        success: true,
        message_id: messageId,
      };
    } catch (err: any) {
      whatsappLogger.error(
        `Gagal kirim pesan WhatsApp ke ${payload.recipient_id}: ${err.message}`,
        err,
        {
          action: 'send_message_error',
          sessionId: entry.sessionId,
          recipientId: payload.recipient_id,
        }
      );
      return {
        success: false,
        error: err.message,
      };
    }
  }
}
