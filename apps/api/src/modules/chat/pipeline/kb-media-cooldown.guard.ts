import { createModuleLogger } from "../../../logs";

const cooldownLogger = createModuleLogger("kb-media-cooldown");

const REDIS_PREFIX = "meseid:kb_media_cooldown:";
const MAX_LOCAL_ENTRIES = 10_000;
export const DEFAULT_KB_MEDIA_COOLDOWN_SECONDS = 60 * 60; // 60 menit

interface BunRedisLike {
  set(key: string, value: string): Promise<unknown>;
  expire(key: string, seconds: number): Promise<unknown>;
  get(key: string): Promise<string | null>;
}

const localCooldownStore = new Map<string, number>();

let redisClient: BunRedisLike | null = null;
let redisInitAttempted = false;
let redisDisabledForTest = false;

function getRedisClient(): BunRedisLike | null {
  if (redisDisabledForTest) return null;
  if (redisInitAttempted) return redisClient;
  redisInitAttempted = true;

  const redisUrl = process.env.REDIS_URL?.trim();
  if (!redisUrl) return null;

  try {
    const BunGlobal = (globalThis as any).Bun;
    const RedisCtor = BunGlobal?.RedisClient;
    if (typeof RedisCtor === "function") {
      redisClient = new RedisCtor(redisUrl) as BunRedisLike;
      return redisClient;
    }
    if (BunGlobal?.redis && typeof BunGlobal.redis.get === "function") {
      redisClient = BunGlobal.redis as BunRedisLike;
      return redisClient;
    }
  } catch (err: any) {
    cooldownLogger.warn(`Redis client tidak tersedia, memakai cooldown lokal: ${err?.message || err}`);
  }
  return null;
}

function pruneLocalStore(now: number): void {
  if (localCooldownStore.size <= MAX_LOCAL_ENTRIES) return;
  for (const [k, exp] of localCooldownStore.entries()) {
    if (exp <= now) localCooldownStore.delete(k);
  }
}

function buildCooldownKey(ownerId: string, channel: string, chatScope: string, kbId: string): string {
  const safeScope = chatScope.trim().toLowerCase().replace(/\s+/g, "_");
  return `${ownerId}:${channel.trim().toLowerCase()}:${safeScope}:${kbId.trim().toLowerCase()}`;
}

const EXPLICIT_MEDIA_REQUEST_RE =
  /\b(?:foto|fotonya|photo|photos|gambar|gambarnya|picture|image|brosur|brosurnya|brochure|poster|posternya|flyer|katalog|katalognya|catalog|catalogue|infografis|banner|qris|qrisnya|barcode|kode\s*qr|qr\s*code|qr|kirim\s*(?:ulang|lagi)|lihat\s*(?:foto|gambar|brosur|poster|katalog|tampilan|qris|qr)|send\s*(?:again|photo|image|picture|brochure|poster|qris|qr))\b/i;

/**
 * Mendeteksi apakah pesan pengguna secara eksplisit meminta foto/gambar/brosur/poster
 * (sehingga tetap boleh dikirim ulang meski masih dalam jendela cooldown).
 */
export function isExplicitMediaRequest(userMessage?: string | null): boolean {
  if (!userMessage || typeof userMessage !== "string") return false;
  return EXPLICIT_MEDIA_REQUEST_RE.test(userMessage);
}

async function isKbMediaOnCooldown(key: string, now: number): Promise<boolean> {
  const localExp = localCooldownStore.get(key);
  if (localExp !== undefined) {
    if (localExp > now) return true;
    localCooldownStore.delete(key);
  }

  const client = getRedisClient();
  if (!client) return false;

  try {
    const val = await client.get(`${REDIS_PREFIX}${key}`);
    if (val !== null && val !== undefined) {
      localCooldownStore.set(key, now + 60_000);
      return true;
    }
  } catch (err: any) {
    cooldownLogger.warn(`Gagal memeriksa cooldown foto KB di Redis: ${err?.message || err}`);
  }
  return false;
}

/**
 * Menyaring daftar `kb_media_ids` dari AI agar foto KB yang sama tidak dikirim berulang-ulang
 * ke pelanggan/chat yang sama dalam jendela cooldown, kecuali diminta secara eksplisit.
 */
export async function filterKbIdsByCooldown(params: {
  ownerId: string;
  channel: string;
  chatScope: string;
  userMessage?: string | null;
  requestedKbIds: string[];
  nowMs?: number;
}): Promise<{ allowedKbIds: string[]; suppressedKbIds: string[]; bypassedByExplicitRequest: boolean }> {
  const uniqueIds = Array.from(
    new Set(params.requestedKbIds.map((id) => String(id).trim()).filter(Boolean))
  );
  if (uniqueIds.length === 0) {
    return { allowedKbIds: [], suppressedKbIds: [], bypassedByExplicitRequest: false };
  }

  if (isExplicitMediaRequest(params.userMessage)) {
    return {
      allowedKbIds: uniqueIds,
      suppressedKbIds: [],
      bypassedByExplicitRequest: true,
    };
  }

  const now = params.nowMs ?? Date.now();
  const allowedKbIds: string[] = [];
  const suppressedKbIds: string[] = [];

  for (const kbId of uniqueIds) {
    const key = buildCooldownKey(params.ownerId, params.channel, params.chatScope, kbId);
    const onCooldown = await isKbMediaOnCooldown(key, now);
    if (onCooldown) {
      suppressedKbIds.push(kbId);
    } else {
      allowedKbIds.push(kbId);
    }
  }

  return { allowedKbIds, suppressedKbIds, bypassedByExplicitRequest: false };
}

/**
 * Menandai `kb_id` yang fotonya berhasil disiapkan agar masuk jendela cooldown anti-spam
 * untuk pasangan tenant + kanal + chat/pelanggan tersebut.
 */
export async function markKbMediaSent(params: {
  ownerId: string;
  channel: string;
  chatScope: string;
  kbIds: string[];
  ttlSeconds?: number;
  nowMs?: number;
}): Promise<void> {
  const uniqueIds = Array.from(
    new Set(params.kbIds.map((id) => String(id).trim()).filter(Boolean))
  );
  if (uniqueIds.length === 0) return;

  const now = params.nowMs ?? Date.now();
  const ttlSeconds = Math.max(1, params.ttlSeconds ?? DEFAULT_KB_MEDIA_COOLDOWN_SECONDS);
  const expiresAt = now + ttlSeconds * 1000;

  pruneLocalStore(now);
  const client = getRedisClient();

  for (const kbId of uniqueIds) {
    const key = buildCooldownKey(params.ownerId, params.channel, params.chatScope, kbId);
    localCooldownStore.set(key, expiresAt);

    if (client) {
      try {
        await client.set(`${REDIS_PREFIX}${key}`, "1");
        await client.expire(`${REDIS_PREFIX}${key}`, ttlSeconds);
      } catch (err: any) {
        cooldownLogger.warn(`Gagal menyimpan cooldown foto KB ke Redis: ${err?.message || err}`);
      }
    }
  }
}

/**
 * Helper khusus pengujian unit untuk membersihkan cache cooldown lokal
 * dan menonaktifkan akses Redis eksternal selama unit test berjalan.
 */
export function clearLocalKbMediaCooldowns(options?: { disableRedis?: boolean }): void {
  localCooldownStore.clear();
  if (options?.disableRedis !== undefined) {
    redisDisabledForTest = options.disableRedis;
  }
}
