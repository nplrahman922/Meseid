import type { WASocket, WAMessage } from '../baileys.loader';
import type { InboundMessagePayload } from '../models/types';
import { ImageOptimizer } from '../../common/media/image-optimizer';
import {
  BOT_MAX_INBOUND_FILE_BYTES,
  evaluateInboundDocumentPreDownload,
} from '../../common/media/inbound-file.policy';
import { InboundMetaExtractor } from '../resolvers/inbound-meta.extractor';
import { InboundReplyDispatcher } from '../dispatch/inbound-reply.dispatcher';
import { logWhatsAppMediaReceived, whatsappLogger } from '../../logs';

interface WhatsAppDocumentInfo {
  fileName?: string;
  mimetype?: string;
  caption?: string;
  fileLength?: number;
}

function extractWhatsAppDocumentInfo(msg: WAMessage): WhatsAppDocumentInfo | null {
  let content = msg.message;
  if (content?.ephemeralMessage?.message) content = content.ephemeralMessage.message;
  if (content?.viewOnceMessage?.message) content = content.viewOnceMessage.message;
  if (content?.viewOnceMessageV2?.message) content = content.viewOnceMessageV2.message;

  const docMsg =
    content?.documentWithCaptionMessage?.message?.documentMessage ||
    content?.documentMessage;
  if (!docMsg) return null;

  const rawLength = docMsg.fileLength;
  const parsedLength =
    typeof rawLength === 'number'
      ? rawLength
      : typeof rawLength === 'bigint'
      ? Number(rawLength)
      : rawLength && typeof (rawLength as any).toNumber === 'function'
      ? (rawLength as any).toNumber()
      : undefined;

  return {
    fileName: docMsg.fileName || undefined,
    mimetype: docMsg.mimetype || undefined,
    caption: docMsg.caption || '',
    fileLength: Number.isFinite(parsedLength) ? parsedLength : undefined,
  };
}

export class WhatsAppDocumentController {
  /**
   * Menangani kiriman berkas dokumen WhatsApp (documentMessage & documentWithCaptionMessage)
   * dengan Pre-Download Security Gate (Lapis 1) sebelum mengunduh buffer ke memori.
   */
  async handleDocumentMessage(
    sock: WASocket,
    msg: WAMessage,
    sessionId: string,
    botPhoneNumber: string
  ): Promise<void> {
    const docInfo = extractWhatsAppDocumentInfo(msg);
    if (!docInfo) return;

    const meta = await InboundMetaExtractor.extract(sock, msg, botPhoneNumber);
    if (!meta) return;

    logWhatsAppMediaReceived(sessionId, meta.externalMsgId, meta.senderId, 'document', meta.remoteJid);

    const gate = evaluateInboundDocumentPreDownload({
      fileName: docInfo.fileName,
      mimeType: docInfo.mimetype,
      fileSizeBytes: docInfo.fileLength,
    });

    if (gate.action === 'block') {
      whatsappLogger.warn(`Dokumen WhatsApp ditolak pra-unduh (${gate.code}): ${gate.reason}`, {
        sessionId,
        senderId: meta.senderId,
        fileName: docInfo.fileName,
        mimeType: docInfo.mimetype,
      });

      const shouldNotify =
        !meta.isGroup || meta.groupCtx.isBotMentioned || meta.groupCtx.isReplyToBot;
      if (shouldNotify && gate.userReply) {
        await InboundReplyDispatcher.sendFormattedReply({
          sock,
          msg,
          replyText: gate.userReply,
          meta,
          botPhoneNumber,
        }).catch(() => {});
      }
      return;
    }

    if (!meta.isGroup) {
      await sock.readMessages([msg.key]).catch(() => {});
      await sock.sendPresenceUpdate('composing', meta.remoteJid).catch(() => {});
    }

    const buffer = await InboundReplyDispatcher.downloadMediaBuffer(
      sock,
      msg,
      sessionId,
      meta.externalMsgId,
      'dokumen'
    );

    if (buffer && buffer.length > BOT_MAX_INBOUND_FILE_BYTES) {
      const shouldNotify =
        !meta.isGroup || meta.groupCtx.isBotMentioned || meta.groupCtx.isReplyToBot;
      if (shouldNotify) {
        await InboundReplyDispatcher.sendFormattedReply({
          sock,
          msg,
          replyText: `Ukuran berkas '${gate.safeFileName}' melebihi batas maksimal 10 MB. Silakan kirim berkas yang lebih ringkas ya.`,
          meta,
          botPhoneNumber,
        }).catch(() => {});
      }
      return;
    }

    const normalizedCaption = await InboundMetaExtractor.normalizeInboundText(
      sock,
      docInfo.caption || '',
      meta,
      botPhoneNumber
    );

    const basePayload = {
      channel: 'whatsapp' as const,
      bot_id: botPhoneNumber || sessionId,
      external_message_id: meta.externalMsgId,
      sender_id: meta.senderId,
      sender_name: meta.senderName,
      chat_id: meta.remoteJid,
      chat_type: (meta.isGroup ? 'group' : 'private') as 'group' | 'private',
      chat_title: meta.groupCtx.chatTitle,
      is_bot_mentioned: meta.groupCtx.isBotMentioned,
      is_reply_to_bot: meta.groupCtx.isReplyToBot,
      text: normalizedCaption,
      quoted_text: InboundMetaExtractor.extractQuotedText(msg),
      timestamp: Number(msg.messageTimestamp) || Math.floor(Date.now() / 1000),
    };

    if (gate.action === 'image_document') {
      let base64Data: string | undefined;
      let photoMimeType = docInfo.mimetype || 'image/jpeg';
      if (buffer) {
        const optimized = await ImageOptimizer.optimize(buffer, photoMimeType);
        base64Data = optimized.base64;
        photoMimeType = optimized.mimeType;
      }
      const payload: InboundMessagePayload = {
        ...basePayload,
        message_type: 'photo',
        attachments: [
          {
            file_id: meta.externalMsgId,
            file_name: gate.safeFileName,
            file_type: 'photo',
            mime_type: photoMimeType,
            file_size: buffer?.length || docInfo.fileLength,
            data_base64: base64Data,
          },
        ],
      };
      await InboundReplyDispatcher.dispatchAndReply(sock, msg, payload, meta, botPhoneNumber);
      return;
    }

    if (gate.action === 'audio_document') {
      const payload: InboundMessagePayload = {
        ...basePayload,
        message_type: 'audio',
        attachments: [
          {
            file_id: meta.externalMsgId,
            file_name: gate.safeFileName,
            file_type: 'audio',
            mime_type: docInfo.mimetype || 'audio/mpeg',
            file_size: buffer?.length || docInfo.fileLength,
            data_base64: buffer ? buffer.toString('base64') : undefined,
          },
        ],
      };
      await InboundReplyDispatcher.dispatchAndReply(sock, msg, payload, meta, botPhoneNumber);
      return;
    }

    const payload: InboundMessagePayload = {
      ...basePayload,
      message_type: 'document',
      attachments: [
        {
          file_id: meta.externalMsgId,
          file_name: gate.safeFileName,
          file_type: 'document',
          mime_type: docInfo.mimetype,
          file_size: buffer?.length || docInfo.fileLength,
          data_base64: buffer ? buffer.toString('base64') : undefined,
        },
      ],
    };

    await InboundReplyDispatcher.dispatchAndReply(sock, msg, payload, meta, botPhoneNumber);
  }
}

export const whatsAppDocumentController = new WhatsAppDocumentController();
