import { getBaileys, type WASocket, type WAMessage } from '../baileys.loader';
import { apiClient } from '../models/api.client';
import type { ActionButton, InboundMessagePayload } from '../models/types';
import { whatsAppView } from '../views/whatsapp.view';
import { OutboundMentionBuilder } from '../formatters/outbound-mention.builder';
import { getBotIdentifiers } from '../resolvers/jid-phone.resolver';
import type { InboundWhatsAppMeta } from '../resolvers/inbound-meta.extractor';
import { whatsappLogger } from '../../logs';

/**
 * Menangani pengunduhan media masuk, pengiriman balasan terformat ke WhatsApp
 * dengan sinkronisasi tag/mention nomor telepon, serta pengelolaan typing presence.
 */
export class InboundReplyDispatcher {
  static async downloadMediaBuffer(
    sock: WASocket,
    msg: WAMessage,
    sessionId: string,
    externalMsgId: string,
    mediaKind: string
  ): Promise<Buffer | null> {
    try {
      const { downloadMediaMessage } = await getBaileys();
      const buffer = await downloadMediaMessage(
        msg,
        'buffer',
        {},
        { logger: whatsappLogger as any, reuploadRequest: sock.updateMediaMessage }
      );
      return Buffer.isBuffer(buffer) ? buffer : null;
    } catch (err: any) {
      whatsappLogger.warn(`Gagal mengunduh buffer ${mediaKind} WhatsApp: ${err.message}`, {
        externalMsgId,
        sessionId,
      });
      return null;
    }
  }

  static async sendFormattedReply(params: {
    sock: WASocket;
    msg: WAMessage;
    replyText: string;
    actionButtons?: ActionButton[];
    meta: InboundWhatsAppMeta;
    botPhoneNumber: string;
  }): Promise<void> {
    const { sock, msg, replyText, actionButtons, meta, botPhoneNumber } = params;
    const fullMessage = whatsAppView.formatReplyWithActions(replyText, actionButtons);
    const sendPayload = OutboundMentionBuilder.build({
      isGroup: meta.isGroup,
      text: fullMessage,
      sender: meta.senderIdentity,
      botIdentifiers: getBotIdentifiers(sock, botPhoneNumber),
      participants: meta.groupCtx.participants,
    });

    await sock.sendMessage(
      meta.remoteJid,
      sendPayload,
      meta.isGroup ? { quoted: msg } : undefined
    );
  }

  static async dispatchAndReply(
    sock: WASocket,
    msg: WAMessage,
    payload: InboundMessagePayload,
    meta: InboundWhatsAppMeta,
    botPhoneNumber: string
  ): Promise<void> {
    let didCompose = !meta.isGroup;

    try {
      const response = await apiClient.sendInboundMessage(payload);

      if (response.reply_text) {
        if (meta.isGroup) {
          await sock.readMessages([msg.key]).catch(() => {});
          await sock.sendPresenceUpdate('composing', meta.remoteJid).catch(() => {});
          didCompose = true;
        }

        await this.sendFormattedReply({
          sock,
          msg,
          replyText: response.reply_text,
          actionButtons: response.action_buttons,
          meta,
          botPhoneNumber,
        });
      }
    } finally {
      if (didCompose) {
        await sock.sendPresenceUpdate('paused', meta.remoteJid).catch(() => {});
      }
    }
  }
}
