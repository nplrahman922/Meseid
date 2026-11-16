import { createModuleLogger } from '../logs';

const logger = createModuleLogger('internal-channels-client');

export interface ActiveTelegramChannelItem {
  ownerId: string;
  botId: string;
  token: string;
  sessionRef: string;
}

export interface ActiveWhatsAppChannelItem {
  ownerId: string;
  sessionId: string;
  externalAccountId: string;
}

export interface ActiveChannelsPayload {
  telegram: ActiveTelegramChannelItem[];
  whatsapp: ActiveWhatsAppChannelItem[];
}

/**
 * Mengambil daftar bot produksi aktif dari Backend API (PostgreSQL channel_connections)
 * saat gateway startup dengan mekanisme retry bertahap.
 */
export async function fetchActiveChannelsFromApi(
  channel?: 'whatsapp' | 'telegram',
  maxAttempts = 5
): Promise<ActiveChannelsPayload> {
  const apiUrl = (process.env.API_INTERNAL_URL || 'http://localhost:3000').replace(/\/+$/, '');
  const secret = process.env.INTERNAL_API_SECRET || '';
  const query = channel ? `?channel=${channel}` : '';
  const targetUrl = `${apiUrl}/api/internal/channels/active${query}`;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetch(targetUrl, {
        method: 'GET',
        headers: {
          'x-internal-secret': secret,
        },
        signal: AbortSignal.timeout(8000),
      });

      if (res.ok) {
        const json = (await res.json()) as any;
        return {
          telegram: Array.isArray(json?.data?.telegram) ? json.data.telegram : [],
          whatsapp: Array.isArray(json?.data?.whatsapp) ? json.data.whatsapp : [],
        };
      }

      logger.warn(`Percobaan ${attempt}/${maxAttempts} gagal memuat channel aktif: HTTP ${res.status}`);
    } catch (err: any) {
      logger.warn(`Percobaan ${attempt}/${maxAttempts} gagal menghubungi API (${targetUrl}): ${err.message}`);
    }

    if (attempt < maxAttempts) {
      await new Promise((resolve) => setTimeout(resolve, attempt * 1500));
    }
  }

  return { telegram: [], whatsapp: [] };
}
