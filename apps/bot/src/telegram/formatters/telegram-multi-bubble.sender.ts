import type { Context, InlineKeyboard } from 'grammy';
import type { OutboundChatAttachment } from '../models/types';
import { TelegramTextFormatter } from './telegram-text.formatter';
import {
  sendTelegramDocumentAttachments,
  sendTelegramImagesWithCaption,
} from './telegram-attachment.sender';
import {
  calculateInterBubbleDelayMs,
  pickImageBubbleIndex,
  resolveOrderedReplyBubbles,
} from '../../common/multi-bubble.helper';

export interface TelegramMultiBubbleOptions {
  replyText?: string;
  replyBubbles?: string[];
  attachments?: OutboundChatAttachment[];
  keyboard?: InlineKeyboard;
  replyToMessageId?: number;
  isGroup?: boolean;
  sleep?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Mengirim balasan Telegram (1 hingga 3 bubble berurutan) dengan jeda indikator mengetik natural,
 * memasangkan foto KB (mis. QRIS/katalog) pada bubble yang tepat, lalu mengirim dokumen bila ada.
 */
export async function sendTelegramMultiBubbleResponse(
  ctx: Context,
  options: TelegramMultiBubbleOptions
): Promise<void> {
  const allAttachments = Array.isArray(options.attachments) ? options.attachments : [];
  const hasImages = allAttachments.some((a) => a.kind === 'image' && a.data_base64 && a.file_name);
  const bubbles = resolveOrderedReplyBubbles(options.replyText, options.replyBubbles);
  const sleepFn = options.sleep ?? defaultSleep;

  if (bubbles.length === 0) {
    if (hasImages) {
      await sendTelegramImagesWithCaption(ctx, allAttachments, undefined, {
        reply_markup: options.keyboard,
        reply_to_message_id: options.replyToMessageId,
      });
    }
    await sendTelegramDocumentAttachments(ctx, allAttachments, options.replyToMessageId);
    return;
  }

  const imageBubbleIdx = hasImages ? pickImageBubbleIndex(bubbles) : -1;

  for (let i = 0; i < bubbles.length; i++) {
    const bubbleText = bubbles[i]!;
    const isFirst = i === 0;
    const isLast = i === bubbles.length - 1;
    const bubbleReplyTo = isFirst ? options.replyToMessageId : undefined;
    const bubbleMarkup = isLast ? options.keyboard : undefined;

    if (!isFirst) {
      if (!options.isGroup) {
        await ctx.replyWithChatAction('typing').catch(() => {});
      }
      await sleepFn(calculateInterBubbleDelayMs(bubbleText));
    }

    if (i === imageBubbleIdx) {
      const imgOutcome = await sendTelegramImagesWithCaption(ctx, allAttachments, bubbleText, {
        reply_markup: bubbleMarkup,
        reply_to_message_id: bubbleReplyTo,
      });
      if (!imgOutcome.textSentAsCaption) {
        await TelegramTextFormatter.replyWithHtmlOrFallback(ctx, bubbleText, {
          reply_markup: bubbleMarkup,
          reply_to_message_id: bubbleReplyTo,
        });
      }
    } else {
      await TelegramTextFormatter.replyWithHtmlOrFallback(ctx, bubbleText, {
        reply_markup: bubbleMarkup,
        reply_to_message_id: bubbleReplyTo,
      });
    }
  }

  await sendTelegramDocumentAttachments(ctx, allAttachments, options.replyToMessageId);
}
