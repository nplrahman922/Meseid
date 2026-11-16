import type { Context } from 'grammy';

export interface TelegramGroupContext {
  chatTitle?: string;
  botUsername?: string;
  isBotMentioned: boolean;
  isReplyToBot: boolean;
  quotedText?: string;
}

/**
 * Mengekstrak konteks grup Telegram (judul grup, username bot, mention @username / text_mention,
 * deteksi apakah reply ditujukan ke bot, serta teks/caption kutipan).
 */
export class TelegramGroupContextExtractor {
  static extract(ctx: Context): TelegramGroupContext {
    const msg: any = ctx.message || ctx.callbackQuery?.message;
    const chatType = ctx.chat?.type;
    const isGroup = chatType === 'group' || chatType === 'supergroup';
    const chatTitle = isGroup ? (ctx.chat as any)?.title?.trim() || undefined : undefined;
    const botUsername = ctx.me?.username || undefined;
    const botIdNum = ctx.me?.id;

    const rawMsg: any = ctx.message;
    const text: string = rawMsg?.text || rawMsg?.caption || '';
    const entities: any[] = rawMsg?.entities || rawMsg?.caption_entities || [];

    const hasEntityMention = entities.some((ent) => {
      if (ent.type === 'mention' && botUsername) {
        const mentioned = text.slice(ent.offset, ent.offset + ent.length).toLowerCase();
        return mentioned === `@${botUsername.toLowerCase()}`;
      }
      if (ent.type === 'text_mention' && ent.user?.id && botIdNum) {
        return ent.user.id === botIdNum;
      }
      return false;
    });

    const hasTextMention = Boolean(
      botUsername && text.toLowerCase().includes(`@${botUsername.toLowerCase()}`)
    );

    const isReplyToBot = Boolean(
      rawMsg?.reply_to_message &&
      botIdNum &&
      rawMsg.reply_to_message.from?.id === botIdNum
    );

    const quotedText =
      rawMsg?.reply_to_message?.text ||
      rawMsg?.reply_to_message?.caption ||
      msg?.text ||
      undefined;

    return {
      chatTitle,
      botUsername,
      isBotMentioned: hasEntityMention || hasTextMention,
      isReplyToBot,
      quotedText: rawMsg ? (rawMsg?.reply_to_message?.text || rawMsg?.reply_to_message?.caption || undefined) : quotedText,
    };
  }
}
