import { RedisClient } from "bun";
import crypto from "node:crypto";

const docInProcessQueues = new Map<string, Promise<unknown>>();
let docRedisClient: RedisClient | null = null;

function getDocRedisClient(): RedisClient | null {
  const url = process.env.REDIS_URL?.trim();
  if (!url) return null;
  if (!docRedisClient) {
    docRedisClient = new RedisClient(url);
  }
  return docRedisClient;
}

async function runDocInProcessMutex<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = docInProcessQueues.get(key) || Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((res) => {
    release = res;
  });
  const chained = prev.then(() => current);
  docInProcessQueues.set(key, chained);

  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (docInProcessQueues.get(key) === chained) {
      docInProcessQueues.delete(key);
    }
  }
}

export interface DocumentLockOptions {
  ttlMs?: number;
  waitTimeoutMs?: number;
  retryDelayMs?: number;
  forceInProcessOnly?: boolean;
}

const UNLOCK_LUA =
  'if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end';

/**
 * Redis Distributed Lock per `document_id` (plus in-process mutex guard)
 * untuk menserialisasi PATCH fields / POST revert paralel (TC-MCP-58).
 */
export async function withDocumentLock<T>(
  documentId: string,
  fn: () => Promise<T>,
  options: DocumentLockOptions = {}
): Promise<T> {
  const ttlMs = options.ttlMs ?? 15000;
  const waitTimeoutMs = options.waitTimeoutMs ?? 10000;
  const retryDelayMs = options.retryDelayMs ?? 50;
  const lockKey = `meseid:lock:document:${documentId}`;

  return runDocInProcessMutex(lockKey, async () => {
    const client = options.forceInProcessOnly ? null : getDocRedisClient();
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
        return await fn();
      }
      await new Promise((r) => setTimeout(r, retryDelayMs));
    }

    if (!acquired) {
      throw new Error("Dokumen sedang diproses oleh permintaan lain. Silakan coba lagi beberapa saat.");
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
