import { getSessionRevocationId, type SessionPayload } from "./session";

const REDIS_PREFIX = "meseid:revoked_session:";
const MAX_LOCAL_ENTRIES = 10_000;
const REDIS_OP_TIMEOUT_MS = 1_200;

function withRedisTimeout<T>(promise: Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Redis operation timeout")), REDIS_OP_TIMEOUT_MS);
    promise
      .then((res) => {
        clearTimeout(timer);
        resolve(res);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

interface BunRedisLike {
  set(key: string, value: string): Promise<unknown>;
  expire(key: string, seconds: number): Promise<unknown>;
  get(key: string): Promise<string | null>;
  del?(key: string): Promise<unknown>;
}

// Fallback in-memory TTL store (dipakai untuk test tanpa Redis & cache lokal jika Redis sedang gangguan)
const localRevokedStore = new Map<string, number>();

let redisClient: BunRedisLike | null = null;
let redisInitAttempted = false;

function getRedisClient(): BunRedisLike | null {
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
    console.warn("[SESSION] Redis client tidak tersedia, menggunakan local revocation store:", err?.message || err);
  }
  return null;
}

function pruneLocalStore(now: number): void {
  if (localRevokedStore.size <= MAX_LOCAL_ENTRIES) return;
  for (const [k, exp] of localRevokedStore.entries()) {
    if (exp <= now) localRevokedStore.delete(k);
  }
}

/**
 * Mencabut sesi secara langsung di sisi server (Redis + cache lokal) hingga masa berlaku token habis.
 */
export async function revokeSession(
  token: string,
  payload?: SessionPayload | null
): Promise<void> {
  if (!token) return;

  const now = Date.now();
  const revId = getSessionRevocationId(token, payload);
  const expiresAt = payload?.exp && payload.exp > now ? payload.exp : now + 24 * 60 * 60 * 1000;
  const ttlSeconds = Math.max(1, Math.ceil((expiresAt - now) / 1000));

  pruneLocalStore(now);
  localRevokedStore.set(revId, expiresAt);

  const client = getRedisClient();
  if (!client) return;

  const key = `${REDIS_PREFIX}${revId}`;
  try {
    await withRedisTimeout(client.set(key, "1"));
    await withRedisTimeout(client.expire(key, ttlSeconds));
  } catch (err: any) {
    console.warn("[SESSION] Gagal menyimpan revokasi sesi ke Redis:", err?.message || err);
  }
}

/**
 * Memeriksa apakah token sesi sudah dicabut di server (Redis / local store).
 */
export async function isSessionRevoked(
  token: string,
  payload?: SessionPayload | null
): Promise<boolean> {
  if (!token) return false;

  const now = Date.now();
  const revId = getSessionRevocationId(token, payload);
  const localExp = localRevokedStore.get(revId);
  if (localExp !== undefined) {
    if (localExp > now) return true;
    localRevokedStore.delete(revId);
  }

  const client = getRedisClient();
  if (!client) return false;

  try {
    const val = await withRedisTimeout(client.get(`${REDIS_PREFIX}${revId}`));
    if (val !== null && val !== undefined) {
      const expiresAt = payload?.exp && payload.exp > now ? payload.exp : now + 60_000;
      localRevokedStore.set(revId, expiresAt);
      return true;
    }
  } catch (err: any) {
    console.warn("[SESSION] Gagal memeriksa revokasi sesi di Redis:", err?.message || err);
  }

  return false;
}

/**
 * Helper khusus pengujian unit untuk membersihkan cache revokasi lokal.
 */
export function clearLocalRevokedSessions(): void {
  localRevokedStore.clear();
}
