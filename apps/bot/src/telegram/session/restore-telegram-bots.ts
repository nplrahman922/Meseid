import { fetchActiveChannelsFromApi } from '../../common/internal-channels.client';
import type { BotInstanceConfig } from '../models/types';
import { telegramLogger } from '../../logs';

/**
 * Memulihkan seluruh bot Telegram tenant yang berstatus 'connected' dari PostgreSQL
 * ketika Bot Gateway startup / restart (tanpa ketergantungan .env fallback).
 */
export async function restoreTelegramBotsFromDb(params: {
  hasBot: (botId: string) => boolean;
  registerBot: (config: BotInstanceConfig) => Promise<unknown>;
}): Promise<number> {
  const { telegram } = await fetchActiveChannelsFromApi('telegram');

  if (telegram.length === 0) {
    telegramLogger.info('Tidak ada bot Telegram berstatus connected di database untuk dipulihkan.');
    return 0;
  }

  const mode: 'polling' | 'webhook' =
    process.env.TELEGRAM_MODE === 'webhook' ? 'webhook' : 'polling';
  const webhookUrl = process.env.TELEGRAM_WEBHOOK_URL?.trim() || undefined;

  let restoredCount = 0;
  for (const item of telegram) {
    if (params.hasBot(item.botId)) {
      continue;
    }

    try {
      await params.registerBot({
        botId: item.botId,
        token: item.token,
        mode,
        webhookUrl,
      });
      restoredCount++;
    } catch (err: any) {
      telegramLogger.error(
        `Gagal memulihkan bot Telegram ID ${item.botId} milik owner ${item.ownerId}: ${err.message}`,
        err
      );
    }
  }

  telegramLogger.info(`Auto-restore selesai: ${restoredCount}/${telegram.length} bot Telegram produksi aktif.`);
  return restoredCount;
}
