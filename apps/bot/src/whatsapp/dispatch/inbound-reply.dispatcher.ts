import { getBaileys, type WASocket, type WAMessage } from '../baileys.loader';
import { apiClient } from '../models/api.client';
import type {
  ActionButton,
  InboundApiResponse,
  InboundMessagePayload,
  OutboundChatAttachment,
} from '../models/types';
import { sendWhatsAppImagesWithCaption } from './outbound-image.dispatcher';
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

  static async sendDocumentAttachments(params: {
    sock: WASocket;
    msg: WAMessage;
    attachments?: OutboundChatAttachment[];
    meta: InboundWhatsAppMeta;
  }): Promise<void> {
    const { sock, msg, attachments, meta } = params;
    if (!Array.isArray(attachments) || attachments.length === 0) return;

    for (const att of attachments) {
      if (!att?.data_base64 || !att?.file_name) continue;
      try {
        await sock.sendMessage(
          meta.remoteJid,
          {
            document: Buffer.from(att.data_base64, 'base64'),
            fileName: att.file_name,
            mimetype: att.mime_type || 'application/octet-stream',
          },
          meta.isGroup ? { quoted: msg } : undefined
        );
      } catch (err: any) {
        whatsappLogger.warn(`Gagal mengirim lampiran dokumen WhatsApp (${att.file_name}): ${err.message}`, {
          chatId: meta.remoteJid,
          fileName: att.file_name,
        });
      }
    }
  }

  /**
   * Mengirim balasan terkoordinasi: foto KB dulu (+ caption teks bila muat), atau teks lalu dokumen.
   */
  static async sendApiResponse(params: {
    sock: WASocket;
    msg: WAMessage;
    response: InboundApiResponse;
    meta: InboundWhatsAppMeta;
    botPhoneNumber: string;
  }): Promise<void> {
    const { sock, msg, response, meta, botPhoneNumber } = params;
    const allAttachments = Array.isArray(response.attachments) ? response.attachments : [];
    const imageAttachments = allAttachments.filter((a) => a.kind === 'image');
    const docAttachments = allAttachments.filter((a) => a.kind !== 'image');

    let textAlreadySent = false;
    if (imageAttachments.length > 0) {
      const imgRes = await sendWhatsAppImagesWithCaption({
        sock,
        msg,
        imageAttachments,
        replyText: response.reply_text,
        actionButtons: response.action_buttons,
        meta,
        botPhoneNumber,
      });
      textAlreadySent = imgRes.textSentAsCaption;
    }

    if (response.reply_text && !textAlreadySent) {
      await this.sendFormattedReply({
        sock,
        msg,
        replyText: response.reply_text,
        actionButtons: response.action_buttons,
        meta,
        botPhoneNumber,
      });
    }

    if (docAttachments.length > 0) {
      await this.sendDocumentAttachments({
        sock,
        msg,
        attachments: docAttachments,
        meta,
      });
    }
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
      const hasAttachments = Array.isArray(response.attachments) && response.attachments.length > 0;
      if (response.reply_text || hasAttachments) {
        if (meta.isGroup) {
          await sock.readMessages([msg.key]).catch(() => {});
          await sock.sendPresenceUpdate('composing', meta.remoteJid).catch(() => {});
          didCompose = true;
        }
        await this.sendApiResponse({ sock, msg, response, meta, botPhoneNumber });
      }
    } finally {
      if (didCompose) {
        await sock.sendPresenceUpdate('paused', meta.remoteJid).catch(() => {});
      }
    }
  }
}
