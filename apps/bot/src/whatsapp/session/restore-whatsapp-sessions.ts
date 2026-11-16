import fs from 'node:fs';
import path from 'node:path';
import { fetchActiveChannelsFromApi } from '../../common/internal-channels.client';
import { getRedisClient } from '../../redis/client';
import { whatsappLogger } from '../../logs';

/**
 * Memeriksa apakah kredensial sesi Baileys sudah tersimpan di Redis atau disk,
 * sehingga auto-restore hanya menghubungkan ulang sesi yang pernah ter-pair (tidak membuat QR kosong).
 */
async function hasStoredWhatsAppCredentials(
  sessionId: string,
  baseSessionPath: string
): Promise<boolean> {
  try {
    const redis = await getRedisClient();
    if (redis) {
      const exists = await redis.hexists(`wa:session:${sessionId}`, '__creds__');
      if (exists === 1) {
        return true;
      }
    }
  } catch {
    // Lanjut periksa fallback disk
  }

  const credsFile = path.join(baseSessionPath, `session_${sessionId}`, 'creds.json');
  return fs.existsSync(credsFile);
}

/**
 * Memulihkan seluruh sesi WhatsApp tenant (format owner_<owner_id>) yang berstatus 'connected'
 * di PostgreSQL saat container Bot Gateway startup / restart.
 */
export async function restoreWhatsAppSessionsFromDb(params: {
  baseSessionPath: string;
  getOrCreateSession: (sessionId: string, ownerId?: string) => Promise<unknown>;
}): Promise<number> {
  const { whatsapp } = await fetchActiveChannelsFromApi('whatsapp');

  if (whatsapp.length === 0) {
    whatsappLogger.info('Tidak ada sesi WhatsApp berstatus connected di database untuk dipulihkan.');
    return 0;
  }

  let restoredCount = 0;
  for (const item of whatsapp) {
    if (!item.sessionId.startsWith('owner_')) {
      continue;
    }

    const hasCreds = await hasStoredWhatsAppCredentials(item.sessionId, params.baseSessionPath);
    if (!hasCreds) {
      whatsappLogger.info(
        `Lewati auto-restore sesi WhatsApp '${item.sessionId}': kredensial belum ditemukan di Redis/disk.`
      );
      continue;
    }

    try {
      await params.getOrCreateSession(item.sessionId, item.ownerId);
      restoredCount++;
    } catch (err: any) {
      whatsappLogger.error(
        `Gagal memulihkan sesi WhatsApp '${item.sessionId}': ${err.message}`,
        err
      );
    }
  }

  whatsappLogger.info(
    `Auto-restore WhatsApp selesai: ${restoredCount}/${whatsapp.length} sesi produksi dihubungkan ulang.`
  );
  return restoredCount;
}
