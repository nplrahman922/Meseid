import { RedisClient } from "bun";
import crypto from "node:crypto";

const inProcessQueues = new Map<string, Promise<unknown>>();
let sharedRedis: RedisClient | null = null;

function getRedisClient(): RedisClient | null {
  const url = process.env.REDIS_URL?.trim();
  if (!url) return null;
  if (!sharedRedis) {
    sharedRedis = new RedisClient(url);
  }
  return sharedRedis;
}

async function runInProcessMutex<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = inProcessQueues.get(key) || Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((res) => {
    release = res;
  });
  const chained = prev.then(() => current);
  inProcessQueues.set(key, chained);

  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (inProcessQueues.get(key) === chained) {
      inProcessQueues.delete(key);
    }
  }
}

export interface FinanceLockOptions {
  ttlMs?: number;
  waitTimeoutMs?: number;
  retryDelayMs?: number;
  forceInProcessOnly?: boolean;
}

const UNLOCK_LUA =
  'if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end';

/**
 * Mengakuisisi Redis Distributed Lock per `owner_id` (dan in-process mutex guard)
 * untuk mencegah balapan write baris & korupsi `last_known_row` saat edit paralel (TC-MCP-45 & 46).
 */
export async function withFinanceSyncLock<T>(
  ownerId: string,
  fn: () => Promise<T>,
  options: FinanceLockOptions = {}
): Promise<T> {
  const ttlMs = options.ttlMs ?? 15000;
  const waitTimeoutMs = options.waitTimeoutMs ?? 10000;
  const retryDelayMs = options.retryDelayMs ?? 60;
  const lockKey = `meseid:lock:finance_sync:${ownerId}`;

  return runInProcessMutex(lockKey, async () => {
    const client = options.forceInProcessOnly ? null : getRedisClient();
    if (!client) {
      return await fn();
    }

    const token = crypto.randomUUID();
    const deadline = Date.now() + waitTimeoutMs;
    let acquired = false;

    while (Date.now() < deadline) {
      try {
        const res = await client.send("SET", [lockKey, token, "NX", "PX", String(ttlMs)]);
        if (res === "OK") {
          acquired = true;
          break;
        }
      } catch {
        // Jika Redis tidak terjangkau pada test lokal, fallback aman ke mutex in-process
        return await fn();
      }
      await new Promise((r) => setTimeout(r, retryDelayMs));
    }

    if (!acquired) {
      throw new Error("Sinkronisasi keuangan sedang diproses oleh permintaan lain. Silakan coba lagi beberapa saat.");
    }

    try {
      return await fn();
    } finally {
      try {
        await client.send("EVAL", [UNLOCK_LUA, "1", lockKey, token]);
      } catch {
        // Biarkan TTL kedaluwarsa secara alami bila koneksi terputus
      }
    }
  });
}
