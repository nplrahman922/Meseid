import { InputFile, type Context, type InlineKeyboard } from 'grammy';
import type { OutboundChatAttachment } from '../models/types';
import { TelegramTextFormatter } from './telegram-text.formatter';

const MAX_TG_CAPTION = 1024;

/**
 * Mengirim lampiran gambar KB di Telegram dengan pesan balasan tepat di bawah foto (caption bila <= 1024 karakter).
 */
export async function sendTelegramImagesWithCaption(
  ctx: Context,
  attachments: OutboundChatAttachment[],
  replyText?: string,
  options?: { reply_markup?: InlineKeyboard; reply_to_message_id?: number }
): Promise<{ textSentAsCaption: boolean }> {
  const validImages = attachments.filter((a) => a.kind === 'image' && a.data_base64 && a.file_name);
  if (validImages.length === 0) return { textSentAsCaption: false };

  const htmlCaption = replyText ? TelegramTextFormatter.formatToTelegramHtml(replyText) : '';
  const canUseCaption = Boolean(htmlCaption && htmlCaption.length <= MAX_TG_CAPTION);
  let textSentAsCaption = false;

  for (let i = 0; i < validImages.length; i++) {
    const att = validImages[i]!;
    const isLast = i === validImages.length - 1;
    const buf = Buffer.from(att.data_base64, 'base64');
    const useMainCaption = isLast && canUseCaption;

    await ctx.replyWithPhoto(new InputFile(buf, att.file_name), {
      ...(useMainCaption
        ? { caption: htmlCaption, parse_mode: 'HTML' as const, reply_markup: options?.reply_markup }
        : att.caption && validImages.length > 1
          ? { caption: att.caption.slice(0, MAX_TG_CAPTION) }
          : {}),
      ...(options?.reply_to_message_id && i === 0
        ? { reply_parameters: { message_id: options.reply_to_message_id } }
        : {}),
    });

    if (useMainCaption) textSentAsCaption = true;
  }

  return { textSentAsCaption };
}

/**
 * Mengirim lampiran dokumen (.pdf / .xlsx) dari respons API ke chat Telegram menggunakan Grammy InputFile.
 */
export async function sendTelegramDocumentAttachments(
  ctx: Context,
  attachments?: OutboundChatAttachment[],
  replyToMessageId?: number
): Promise<void> {
  if (!Array.isArray(attachments) || attachments.length === 0) return;

  for (const att of attachments) {
    if (att.kind === 'image' || !att?.data_base64 || !att?.file_name) continue;
    const buf = Buffer.from(att.data_base64, 'base64');
    await ctx.replyWithDocument(new InputFile(buf, att.file_name), {
      ...(replyToMessageId ? { reply_parameters: { message_id: replyToMessageId } } : {}),
    });
  }
}
