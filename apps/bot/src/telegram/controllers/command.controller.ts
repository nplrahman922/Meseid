import type { Context } from 'grammy';
import { telegramView } from '../views/telegram.view';
import { telegramLogger } from '../../logs';

export class CommandController {
  /**
   * Di dalam grup, abaikan command generik (/start, /help, /status) kecuali menyebut @username bot ini
   * agar tidak membanjiri obrolan atau bentrok dengan bot lain.
   */
  private shouldHandleGroupCommand(ctx: Context): boolean {
    if (!ctx.chat || ctx.chat.type === 'private') return true;
    const text = (ctx.message?.text || '').trim().toLowerCase();
    const botUsername = ctx.me?.username?.toLowerCase();
    return Boolean(botUsername && text.includes(`@${botUsername}`));
  }

  /**
   * Menangani perintah /start
   */
  async handleStart(ctx: Context): Promise<void> {
    if (!this.shouldHandleGroupCommand(ctx)) return;

    const firstName = ctx.from?.first_name;
    const botName = ctx.me?.first_name || 'Asisten Bisnis';
    telegramLogger.info(`Perintah /start diterima dari user ${ctx.from?.id} (@${ctx.from?.username || firstName})`, {
      action: 'command_start',
      senderId: ctx.from?.id.toString(),
      chatId: ctx.chat?.id.toString(),
    });

    const message = telegramView.renderWelcome(firstName, botName);
    const replyParameters =
      ctx.chat && ctx.chat.type !== 'private' && ctx.message?.message_id
        ? { message_id: ctx.message.message_id }
        : undefined;
    await ctx.reply(message, { parse_mode: 'Markdown', reply_parameters: replyParameters });
  }

  /**
   * Menangani perintah /help
   */
  async handleHelp(ctx: Context): Promise<void> {
    if (!this.shouldHandleGroupCommand(ctx)) return;

    telegramLogger.info(`Perintah /help diterima dari user ${ctx.from?.id}`, {
      action: 'command_help',
      senderId: ctx.from?.id.toString(),
    });

    const message = telegramView.renderHelp();
    const replyParameters =
      ctx.chat && ctx.chat.type !== 'private' && ctx.message?.message_id
        ? { message_id: ctx.message.message_id }
        : undefined;
    await ctx.reply(message, { parse_mode: 'Markdown', reply_parameters: replyParameters });
  }

  /**
   * Menangani perintah /status
   */
  async handleStatus(ctx: Context): Promise<void> {
    if (!this.shouldHandleGroupCommand(ctx)) return;

    const botName = ctx.me?.first_name || 'Meseid Bot';
    const botId = ctx.me?.id.toString() || 'Unknown';
    const mode = process.env.TELEGRAM_MODE || 'polling';

    telegramLogger.info(`Perintah /status diterima dari user ${ctx.from?.id}`, {
      action: 'command_status',
      botId,
      senderId: ctx.from?.id.toString(),
    });

    const message = telegramView.renderStatus(botName, botId, mode, true);
    const replyParameters =
      ctx.chat && ctx.chat.type !== 'private' && ctx.message?.message_id
        ? { message_id: ctx.message.message_id }
        : undefined;
    await ctx.reply(message, { parse_mode: 'Markdown', reply_parameters: replyParameters });
  }

  /**
   * Menangani perintah /otp (Inverted OTP Telegram)
   */
  async handleOtp(ctx: Context): Promise<void> {
    if (!ctx.from || !ctx.me) return;

    if (ctx.chat && ctx.chat.type !== 'private') {
      await ctx.reply(
        '🔒 Demi keamanan akun toko, perintah /otp hanya dapat digunakan melalui chat pribadi (DM) dengan bot ini.',
        ctx.message?.message_id ? { reply_parameters: { message_id: ctx.message.message_id } } : undefined
      );
      return;
    }

    const botId = ctx.me.id.toString();
    const chatId = ctx.from.id.toString();

    telegramLogger.info(`Permintaan /otp dari user ${chatId} ke bot ${botId}`, {
      action: 'command_otp',
      botId,
      chatId,
    });

    const apiUrl = (process.env.API_INTERNAL_URL || 'http://localhost:3000').replace(/\/+$/, '');
    const secret = process.env.INTERNAL_API_SECRET || '';

    try {
      const res = await fetch(`${apiUrl}/api/internal/telegram/generate-otp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-internal-secret': secret,
        },
        body: JSON.stringify({
          bot_id: botId,
          chat_id: chatId,
        }),
      });

      if (!res.ok) {
        const errorJson = (await res.json().catch(() => ({}))) as any;
        const errorMsg =
          errorJson?.error ||
          '⚠️ Maaf, bot ini belum terhubung dengan akun toko di Meseid atau sistem sedang sibuk. Silakan pastikan token bot sudah ditautkan di dashboard.';
        await ctx.reply(errorMsg, {
          reply_markup: { remove_keyboard: true },
        });
        return;
      }

      const json = (await res.json()) as { status: string; code?: string; error?: string };
      if (json.status === 'ok' && json.code) {
        const replyText =
          `🔐 *Kode Verifikasi Telegram Meseid*\n\n` +
          `Kode OTP Anda:\n` +
          `*${json.code}*\n\n` +
          `Masukkan 6 digit kode ini pada halaman Overview/Kanal Meseid untuk menautkan akun Anda sebagai Pemilik Toko.\n` +
          `_(Kode ini berlaku selama 5 menit)_`;

        await ctx.reply(replyText, {
          parse_mode: 'Markdown',
          reply_markup: { remove_keyboard: true },
        });
      } else {
        await ctx.reply(json.error || '⚠️ Gagal membuat kode OTP. Silakan coba kembali.', {
          reply_markup: { remove_keyboard: true },
        });
      }
    } catch (err: any) {
      telegramLogger.error('Kesalahan saat memproses perintah /otp', err);
      await ctx.reply('⚠️ Terjadi kendala saat menghubungi server Meseid. Silakan coba beberapa saat lagi.', {
        reply_markup: { remove_keyboard: true },
      });
    }
  }
}

export const commandController = new CommandController();
