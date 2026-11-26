import type { Context } from 'grammy';
import { apiClient } from '../models/api.client';
import { telegramView } from '../views/telegram.view';
import { TelegramTextFormatter } from '../formatters/telegram-text.formatter';
import { TelegramGroupContextExtractor } from '../formatters/group-context.extractor';
import {
  sendTelegramDocumentAttachments,
  sendTelegramImagesWithCaption,
} from '../formatters/telegram-attachment.sender';
import { photoController } from './photo.controller';
import { callbackController } from './callback.controller';
import type { InboundMessagePayload } from '../models/types';
import { chatPacer } from '../../common/chat.pacer';
import { logMessageReceived, telegramLogger } from '../../logs';

export class ChatController {
  /**
   * Menangani pesan teks biasa dari pengguna Telegram.
   */
  async handleTextMessage(ctx: Context): Promise<void> {
    if (!ctx.message || !ctx.message.text || !ctx.from || !ctx.chat || !ctx.me) {
      return;
    }

    const senderName = [ctx.from.first_name, ctx.from.last_name].filter(Boolean).join(' ');
    const botId = ctx.me.id.toString();
    const externalMsgId = ctx.message.message_id.toString();
    const senderId = ctx.from.id.toString();
    const chatId = ctx.chat.id.toString();
    const isGroup = ctx.chat.type === 'group' || ctx.chat.type === 'supergroup';
    const groupCtx = TelegramGroupContextExtractor.extract(ctx);

    logMessageReceived(botId, externalMsgId, senderId, ctx.message.text, chatId);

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
      message_type: 'text',
      text: ctx.message.text,
      quoted_text: groupCtx.quotedText,
      timestamp: ctx.message.date,
    };

    // Di chat pribadi, beri indikator mengetik sejak awal; di grup, tunda sampai API membalas.
    if (!isGroup) {
      await ctx.replyWithChatAction('typing').catch(() => {});
    }

    chatPacer.enqueueMessage({
      channel: 'telegram',
      botId,
      senderId,
      chatId,
      messageId: externalMsgId,
      text: ctx.message.text.trim(),
      payload,
      sendPresence: async () => {
        if (!isGroup) {
          await ctx.replyWithChatAction('typing').catch(() => {});
        }
      },
      onFlush: async (mergedText, latestPayload) => {
        const startTime = Date.now();
        if (!isGroup) {
          await ctx.replyWithChatAction('typing').catch(() => {});
        }
        try {
          const response = await apiClient.sendInboundMessage({
            ...latestPayload,
            text: mergedText,
          });

          const allAttachments = Array.isArray(response.attachments) ? response.attachments : [];
          if (response.reply_text || allAttachments.length > 0) {
            if (response.reply_text) {
              const targetDelay = chatPacer.calculateDynamicDelay('telegram', response.reply_text.length);
              const elapsed = Date.now() - startTime;
              const remainingDelay = Math.max(targetDelay - elapsed, 500);
              await ctx.replyWithChatAction('typing').catch(() => {});
              await new Promise((resolve) => setTimeout(resolve, remainingDelay));
            }

            const keyboard = telegramView.renderInlineKeyboard(response.action_buttons);
            const replyToMsgId = isGroup ? ctx.message!.message_id : undefined;
            const imgOutcome = await sendTelegramImagesWithCaption(ctx, allAttachments, response.reply_text, {
              reply_markup: keyboard,
              reply_to_message_id: replyToMsgId,
            });
            if (response.reply_text && !imgOutcome.textSentAsCaption) {
              await TelegramTextFormatter.replyWithHtmlOrFallback(ctx, response.reply_text, {
                reply_markup: keyboard,
                reply_to_message_id: replyToMsgId,
              });
            }
            await sendTelegramDocumentAttachments(ctx, allAttachments, replyToMsgId);
          }
        } catch (err: any) {
          telegramLogger.error(`Gagal memproses pesan teks Telegram: ${err.message}`, err, {
            botId,
            senderId,
          });

          if (!isGroup || groupCtx.isBotMentioned || groupCtx.isReplyToBot) {
            await ctx.reply(
              'Mohon maaf, terjadi kendala saat memproses pesan Anda. Silakan coba kembali.',
              isGroup ? { reply_parameters: { message_id: ctx.message!.message_id } } : undefined
            ).catch(() => {});
          }
        }
      },
    });
  }

  /**
   * Menangani pesan yang diedit oleh pengguna Telegram sebelum buffer pacer dikirim.
   */
  async handleEditedTextMessage(ctx: Context): Promise<void> {
    if (!ctx.editedMessage || !ctx.editedMessage.text || !ctx.from || !ctx.me) {
      return;
    }

    const botId = ctx.me.id.toString();
    const senderId = ctx.from.id.toString();
    const chatId = ctx.chat?.id.toString();
    const messageId = ctx.editedMessage.message_id.toString();
    const newText = ctx.editedMessage.text.trim();

    const updated = chatPacer.updateEditedMessage(
      'telegram',
      botId,
      senderId,
      messageId,
      newText,
      chatId
    );

    if (updated && ctx.chat?.type === 'private') {
      await ctx.replyWithChatAction('typing').catch(() => {});
    }
  }

  /**
   * Delegasi ke photoController untuk kompatibilitas ke belakang.
   */
  async handlePhotoMessage(ctx: Context): Promise<void> {
    return photoController.handlePhotoMessage(ctx);
  }

  /**
   * Delegasi ke callbackController untuk kompatibilitas ke belakang.
   */
  async handleCallbackQuery(ctx: Context): Promise<void> {
    return callbackController.handleCallbackQuery(ctx);
  }
}

export const chatController = new ChatController();
