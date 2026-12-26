import type { WASocket, WAMessage } from '../baileys.loader';
import { apiClient } from '../models/api.client';
import type { InboundMessagePayload } from '../models/types';
import { chatPacer } from '../../common/chat.pacer';
import { ImageOptimizer } from '../../common/media/image-optimizer';
import {
  InboundMetaExtractor,
  type InboundWhatsAppMeta,
} from '../resolvers/inbound-meta.extractor';
import { InboundReplyDispatcher } from '../dispatch/inbound-reply.dispatcher';
import {
  logWhatsAppMessageReceived,
  logWhatsAppMediaReceived,
  logWhatsAppCallbackReceived,
} from '../../logs';

export class ChatController {
  private buildBasePayload(
    meta: InboundWhatsAppMeta,
    sessionId: string,
    botPhoneNumber: string,
    msg: WAMessage
  ): Omit<InboundMessagePayload, 'message_type'> {
    return {
      channel: 'whatsapp',
      bot_id: botPhoneNumber || sessionId,
      external_message_id: meta.externalMsgId,
      sender_id: meta.senderId,
      sender_name: meta.senderName,
      chat_id: meta.remoteJid,
      chat_type: meta.isGroup ? 'group' : 'private',
      chat_title: meta.groupCtx.chatTitle,
      is_bot_mentioned: meta.groupCtx.isBotMentioned,
      is_reply_to_bot: meta.groupCtx.isReplyToBot,
      timestamp: Number(msg.messageTimestamp) || Math.floor(Date.now() / 1000),
    };
  }

  /**
   * Menangani pesan teks biasa dari pengguna WhatsApp.
   */
  async handleTextMessage(
    sock: WASocket,
    msg: WAMessage,
    text: string,
    sessionId: string,
    botPhoneNumber: string,
    quotedText?: string
  ): Promise<void> {
    const meta = await InboundMetaExtractor.extract(sock, msg, botPhoneNumber);
    if (!meta) return;

    const normalizedText = await InboundMetaExtractor.normalizeInboundText(
      sock,
      text.trim(),
      meta,
      botPhoneNumber
    );

    logWhatsAppMessageReceived(
      sessionId,
      meta.externalMsgId,
      meta.senderId,
      normalizedText,
      meta.remoteJid
    );

    if (!meta.isGroup) {
      await sock.readMessages([msg.key]).catch(() => {});
    }

    const botId = botPhoneNumber || sessionId;
    const payload: InboundMessagePayload = {
      ...this.buildBasePayload(meta, sessionId, botPhoneNumber, msg),
      message_type: 'text',
      text: normalizedText,
      quoted_text: quotedText,
      is_from_me: Boolean(msg.key.fromMe),
    };

    chatPacer.enqueueMessage({
      channel: 'whatsapp',
      botId,
      senderId: meta.senderId,
      chatId: meta.remoteJid,
      messageId: meta.externalMsgId,
      text: normalizedText,
      payload,
      sendPresence: async () => {
        if (!meta.isGroup) {
          await sock.sendPresenceUpdate('composing', meta.remoteJid).catch(() => {});
        }
      },
      onFlush: async (mergedText, latestPayload) => {
        const startTime = Date.now();
        let didCompose = !meta.isGroup;
        if (!meta.isGroup) {
          await sock.sendPresenceUpdate('composing', meta.remoteJid).catch(() => {});
        }

        try {
          const response = await apiClient.sendInboundMessage({
            ...latestPayload,
            text: mergedText,
          });

          const hasAttachments = Array.isArray(response.attachments) && response.attachments.length > 0;
          if (response.reply_text || hasAttachments) {
            if (meta.isGroup) {
              await sock.readMessages([msg.key]).catch(() => {});
            }

            if (response.reply_text) {
              const targetDelay = chatPacer.calculateDynamicDelay(
                'whatsapp',
                response.reply_text.length
              );
              const remainingDelay = Math.max(targetDelay - (Date.now() - startTime), 1000);

              await sock.sendPresenceUpdate('composing', meta.remoteJid).catch(() => {});
              didCompose = true;
              await new Promise((resolve) => setTimeout(resolve, remainingDelay));
            }

            await InboundReplyDispatcher.sendApiResponse({
              sock,
              msg,
              response,
              meta,
              botPhoneNumber,
            });
          }
        } finally {
          if (didCompose) {
            await sock.sendPresenceUpdate('paused', meta.remoteJid).catch(() => {});
          }
        }
      },
    });
  }

  /**
   * Menangani kiriman media foto/struk belanja dari pengguna WhatsApp.
   */
  async handlePhotoMessage(
    sock: WASocket,
    msg: WAMessage,
    caption: string,
    sessionId: string,
    botPhoneNumber: string
  ): Promise<void> {
    const meta = await InboundMetaExtractor.extract(sock, msg, botPhoneNumber);
    if (!meta) return;

    logWhatsAppMediaReceived(sessionId, meta.externalMsgId, meta.senderId, 'photo', meta.remoteJid);

    if (!meta.isGroup) {
      await sock.readMessages([msg.key]).catch(() => {});
      await sock.sendPresenceUpdate('composing', meta.remoteJid).catch(() => {});
    }

    let base64Data: string | undefined;
    let photoMimeType = 'image/jpeg';
    const buffer = await InboundReplyDispatcher.downloadMediaBuffer(
      sock,
      msg,
      sessionId,
      meta.externalMsgId,
      'media foto'
    );
    if (buffer) {
      const optimized = await ImageOptimizer.optimize(buffer, 'image/jpeg');
      base64Data = optimized.base64;
      photoMimeType = optimized.mimeType;
    }

    const normalizedCaption = await InboundMetaExtractor.normalizeInboundText(
      sock,
      caption,
      meta,
      botPhoneNumber
    );

    const payload: InboundMessagePayload = {
      ...this.buildBasePayload(meta, sessionId, botPhoneNumber, msg),
      message_type: 'photo',
      text: normalizedCaption,
      quoted_text: InboundMetaExtractor.extractQuotedText(msg),
      attachments: [
        {
          file_id: meta.externalMsgId,
          file_type: 'photo',
          mime_type: photoMimeType,
          data_base64: base64Data,
        },
      ],
    };

    await InboundReplyDispatcher.dispatchAndReply(sock, msg, payload, meta, botPhoneNumber);
  }

  /**
   * Menangani kiriman rekaman suara / voice notes dari pengguna WhatsApp.
   */
  async handleAudioMessage(
    sock: WASocket,
    msg: WAMessage,
    sessionId: string,
    botPhoneNumber: string
  ): Promise<void> {
    const meta = await InboundMetaExtractor.extract(sock, msg, botPhoneNumber);
    if (!meta) return;

    logWhatsAppMediaReceived(sessionId, meta.externalMsgId, meta.senderId, 'audio', meta.remoteJid);

    if (!meta.isGroup) {
      await sock.readMessages([msg.key]).catch(() => {});
      await sock.sendPresenceUpdate('composing', meta.remoteJid).catch(() => {});
    }

    const buffer = await InboundReplyDispatcher.downloadMediaBuffer(
      sock,
      msg,
      sessionId,
      meta.externalMsgId,
      'audio'
    );

    const payload: InboundMessagePayload = {
      ...this.buildBasePayload(meta, sessionId, botPhoneNumber, msg),
      message_type: 'audio',
      text: '',
      quoted_text: InboundMetaExtractor.extractQuotedText(msg),
      attachments: [
        {
          file_id: meta.externalMsgId,
          file_type: 'audio',
          mime_type: 'audio/ogg; codecs=opus',
          data_base64: buffer ? buffer.toString('base64') : undefined,
        },
      ],
    };

    await InboundReplyDispatcher.dispatchAndReply(sock, msg, payload, meta, botPhoneNumber);
  }

  /**
   * Menangani interaksi tombol callback atau pemilihan opsi respon.
   */
  async handleCallbackAction(
    sock: WASocket,
    msg: WAMessage,
    callbackData: string,
    sessionId: string,
    botPhoneNumber: string
  ): Promise<void> {
    const meta = await InboundMetaExtractor.extract(sock, msg, botPhoneNumber);
    if (!meta) return;

    logWhatsAppCallbackReceived(sessionId, callbackData, meta.senderId);

    if (!meta.isGroup) {
      await sock.sendPresenceUpdate('composing', meta.remoteJid).catch(() => {});
    }

    const payload: InboundMessagePayload = {
      ...this.buildBasePayload(meta, sessionId, botPhoneNumber, msg),
      message_type: 'callback',
      callback_data: callbackData,
    };

    await InboundReplyDispatcher.dispatchAndReply(sock, msg, payload, meta, botPhoneNumber);
  }
}

export const chatController = new ChatController();
