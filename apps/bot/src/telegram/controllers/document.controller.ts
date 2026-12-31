import type { Context } from 'grammy';
import { apiClient } from '../models/api.client';
import { telegramView } from '../views/telegram.view';
import { telegramMediaDownloader } from '../media/telegram-media.downloader';
import { TelegramGroupContextExtractor } from '../formatters/group-context.extractor';
import { sendTelegramMultiBubbleResponse } from '../formatters/telegram-multi-bubble.sender';
import type { InboundMessagePayload } from '../models/types';
import { ImageOptimizer } from '../../common/media/image-optimizer';
import {
  BOT_MAX_INBOUND_FILE_BYTES,
  evaluateInboundDocumentPreDownload,
} from '../../common/media/inbound-file.policy';
import { telegramLogger } from '../../logs';

export class TelegramDocumentController {
  /**
   * Menangani kiriman berkas dokumen Telegram (message:document) dengan
   * Pre-Download Security Gate (Lapis 1) sebelum mengunduh file dari Telegram Cloud.
   */
  async handleDocumentMessage(ctx: Context): Promise<void> {
    if (!ctx.message || !ctx.message.document || !ctx.from || !ctx.chat || !ctx.me) {
      return;
    }

    const doc = ctx.message.document;
    const senderName = [ctx.from.first_name, ctx.from.last_name].filter(Boolean).join(' ');
    const botId = ctx.me.id.toString();
    const externalMsgId = ctx.message.message_id.toString();
    const senderId = ctx.from.id.toString();
    const chatId = ctx.chat.id.toString();
    const isGroup = ctx.chat.type === 'group' || ctx.chat.type === 'supergroup';
    const groupCtx = TelegramGroupContextExtractor.extract(ctx);

    const gate = evaluateInboundDocumentPreDownload({
      fileName: doc.file_name,
      mimeType: doc.mime_type,
      fileSizeBytes: doc.file_size,
    });

    if (gate.action === 'block') {
      telegramLogger.warn(`Dokumen Telegram ditolak pra-unduh (${gate.code}): ${gate.reason}`, {
        botId,
        senderId,
        fileName: doc.file_name,
        mimeType: doc.mime_type,
      });

      const shouldNotify = !isGroup || groupCtx.isBotMentioned || groupCtx.isReplyToBot;
      if (shouldNotify && gate.userReply) {
        await ctx
          .reply(
            gate.userReply,
            isGroup ? { reply_parameters: { message_id: ctx.message.message_id } } : undefined
          )
          .catch(() => {});
      }
      return;
    }

    if (!isGroup) {
      await ctx.replyWithChatAction('upload_document').catch(() => {});
    }

    const downloaded = await telegramMediaDownloader.downloadFile(
      ctx,
      doc.file_id,
      BOT_MAX_INBOUND_FILE_BYTES
    );

    const basePayload = {
      channel: 'telegram' as const,
      bot_id: botId,
      bot_username: groupCtx.botUsername,
      external_message_id: externalMsgId,
      sender_id: senderId,
      sender_name: senderName,
      sender_username: ctx.from.username,
      chat_id: chatId,
      chat_type: ctx.chat.type as any,
      chat_title: groupCtx.chatTitle,
      is_bot_mentioned: groupCtx.isBotMentioned,
      is_reply_to_bot: groupCtx.isReplyToBot,
      text: ctx.message.caption || '',
      quoted_text: groupCtx.quotedText,
      timestamp: ctx.message.date,
    };

    let payload: InboundMessagePayload;

    if (gate.action === 'image_document') {
      const optimized = downloaded?.buffer
        ? await ImageOptimizer.optimize(downloaded.buffer, doc.mime_type || 'image/jpeg')
        : undefined;
      payload = {
        ...basePayload,
        message_type: 'photo',
        attachments: [
          {
            file_id: doc.file_id,
            file_name: gate.safeFileName,
            file_type: 'photo',
            mime_type: optimized?.mimeType || doc.mime_type || 'image/jpeg',
            file_size: optimized?.buffer.length || doc.file_size,
            data_base64: optimized?.base64,
          },
        ],
      };
    } else if (gate.action === 'audio_document') {
      payload = {
        ...basePayload,
        message_type: 'audio',
        attachments: [
          {
            file_id: doc.file_id,
            file_name: gate.safeFileName,
            file_type: 'audio',
            mime_type: doc.mime_type || 'audio/mpeg',
            file_size: downloaded?.buffer.length || doc.file_size,
            data_base64: downloaded?.buffer.toString('base64'),
          },
        ],
      };
    } else {
      payload = {
        ...basePayload,
        message_type: 'document',
        attachments: [
          {
            file_id: doc.file_id,
            file_name: gate.safeFileName,
            file_type: 'document',
            mime_type: doc.mime_type,
            file_size: downloaded?.buffer.length || doc.file_size,
            data_base64: downloaded?.buffer.toString('base64'),
          },
        ],
      };
    }

    try {
      const response = await apiClient.sendInboundMessage(payload);
      if (
        response.reply_text ||
        (response.reply_bubbles && response.reply_bubbles.length > 0) ||
        (response.attachments && response.attachments.length > 0)
      ) {
        const keyboard = telegramView.renderInlineKeyboard(response.action_buttons);
        await sendTelegramMultiBubbleResponse(ctx, {
          replyText: response.reply_text,
          replyBubbles: response.reply_bubbles,
          attachments: response.attachments,
          keyboard,
          replyToMessageId: isGroup ? ctx.message.message_id : undefined,
          isGroup,
        });
      }
    } catch (err: any) {
      telegramLogger.error(`Gagal memproses dokumen Telegram: ${err.message}`, err, {
        botId,
        senderId,
        fileId: doc.file_id,
        fileName: doc.file_name,
      });

      if (!isGroup || groupCtx.isBotMentioned || groupCtx.isReplyToBot) {
        await ctx
          .reply(
            'Mohon maaf, terjadi kendala saat memproses berkas Anda. Silakan coba kirim ulang ya.',
            isGroup ? { reply_parameters: { message_id: ctx.message.message_id } } : undefined
          )
          .catch(() => {});
      }
    }
  }
}

export const telegramDocumentController = new TelegramDocumentController();
