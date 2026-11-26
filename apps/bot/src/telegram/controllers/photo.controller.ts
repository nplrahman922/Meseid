import type { Context } from 'grammy';
import { apiClient } from '../models/api.client';
import { telegramView } from '../views/telegram.view';
import { telegramMediaDownloader } from '../media/telegram-media.downloader';
import { TelegramTextFormatter } from '../formatters/telegram-text.formatter';
import { TelegramGroupContextExtractor } from '../formatters/group-context.extractor';
import { sendTelegramDocumentAttachments } from '../formatters/telegram-attachment.sender';
import type { InboundMessagePayload } from '../models/types';
import { logPhotoReceived, telegramLogger } from '../../logs';

export class PhotoController {
  /**
   * Menangani kiriman foto (misal: nota fisik / struk belanja) dari pengguna Telegram.
   */
  async handlePhotoMessage(ctx: Context): Promise<void> {
    if (!ctx.message || !ctx.message.photo || !ctx.from || !ctx.chat || !ctx.me) {
      return;
    }

    const photos = ctx.message.photo;
    const highestResPhoto = photos[photos.length - 1];
    const senderName = [ctx.from.first_name, ctx.from.last_name].filter(Boolean).join(' ');
    const botId = ctx.me.id.toString();
    const externalMsgId = ctx.message.message_id.toString();
    const senderId = ctx.from.id.toString();
    const chatId = ctx.chat.id.toString();
    const isGroup = ctx.chat.type === 'group' || ctx.chat.type === 'supergroup';
    const groupCtx = TelegramGroupContextExtractor.extract(ctx);

    logPhotoReceived(botId, externalMsgId, senderId, highestResPhoto.file_id, chatId);

    // Tampilkan indikator upload foto hanya di DM; di grup tunggu keputusan AccessGate
    if (!isGroup) {
      await ctx.replyWithChatAction('upload_photo').catch(() => {});
    }

    // Unduh dan optimalkan foto HP menjadi JPEG terkompresi & Base64
    const optimized = await telegramMediaDownloader.downloadAndOptimizePhoto(
      ctx,
      highestResPhoto.file_id
    );

    const payload: InboundMessagePayload = {
      channel: 'telegram',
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
      message_type: 'photo',
      text: ctx.message.caption || '',
      quoted_text: groupCtx.quotedText,
      attachments: [
        {
          file_id: highestResPhoto.file_id,
          file_type: 'photo',
          mime_type: optimized?.mimeType || 'image/jpeg',
          file_size: optimized?.buffer.length || highestResPhoto.file_size,
          data_base64: optimized?.base64,
        },
      ],
      timestamp: ctx.message.date,
    };

    try {
      const response = await apiClient.sendInboundMessage(payload);

      if (response.reply_text) {
        const keyboard = telegramView.renderInlineKeyboard(response.action_buttons);
        await TelegramTextFormatter.replyWithHtmlOrFallback(ctx, response.reply_text, {
          reply_markup: keyboard,
          reply_to_message_id: isGroup ? ctx.message.message_id : undefined,
        });
        await sendTelegramDocumentAttachments(
          ctx,
          response.attachments,
          isGroup ? ctx.message.message_id : undefined
        );
      }
    } catch (err: any) {
      telegramLogger.error(`Gagal memproses foto nota belanja Telegram: ${err.message}`, err, {
        botId,
        senderId,
        fileId: highestResPhoto.file_id,
      });

      if (!isGroup || groupCtx.isBotMentioned || groupCtx.isReplyToBot) {
        await ctx.reply(
          'Mohon maaf, terjadi kendala saat memproses gambar/nota Anda. Silakan coba kirim ulang ya.',
          isGroup ? { reply_parameters: { message_id: ctx.message.message_id } } : undefined
        ).catch(() => {});
      }
    }
  }
}

export const photoController = new PhotoController();
