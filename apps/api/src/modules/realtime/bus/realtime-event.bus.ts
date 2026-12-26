import type {
  InternalRealtimeMessage,
  RealtimeDomain,
  RealtimeInvalidationEvent,
} from "../realtime.types";

type RealtimeListener = (event: RealtimeInvalidationEvent) => void;

const REDIS_CHANNEL = "meseid:rt:events";
const COALESCE_WINDOW_MS = 150;
const MAX_CONNECTIONS_PER_KEY = 10;
const MAX_GLOBAL_CONNECTIONS = 200;
const INSTANCE_ORIGIN_ID = `${process.pid}-${Math.random().toString(36).slice(2, 10)}`;

const listenersByKey = new Map<string, Set<RealtimeListener>>();
let totalConnections = 0;

interface PendingBatch {
  scope: "owner" | "admin";
  domains: Set<RealtimeDomain>;
  reason?: string;
  timer: ReturnType<typeof setTimeout>;
}

const pendingBatches = new Map<string, PendingBatch>();

interface BunRedisPubSubLike {
  publish?: (channel: string, message: string) => Promise<unknown>;
  subscribe?: (channel: string, listener: (message: string, channel: string) => void) => Promise<unknown>;
}

let redisInitAttempted = false;
let redisPub: BunRedisPubSubLike | null = null;
let redisSub: BunRedisPubSubLike | null = null;

function ensureRedisBridge(): void {
  if (redisInitAttempted) return;
  redisInitAttempted = true;

  if (process.env.NODE_ENV === "test" || process.env.DISABLE_REALTIME_REDIS === "true") {
    return;
  }

  const redisUrl = process.env.REDIS_URL?.trim();
  if (!redisUrl) return;

  try {
    const BunGlobal = (globalThis as any).Bun;
    const RedisCtor = BunGlobal?.RedisClient;
    if (typeof RedisCtor !== "function") return;

    const pub = new RedisCtor(redisUrl) as BunRedisPubSubLike;
    const sub = new RedisCtor(redisUrl) as BunRedisPubSubLike;

    if (typeof pub.publish !== "function" || typeof sub.subscribe !== "function") {
      return;
    }

    redisPub = pub;
    redisSub = sub;

    Promise.resolve(
      sub.subscribe(REDIS_CHANNEL, (rawMessage: string) => {
        try {
          const parsed = JSON.parse(rawMessage) as InternalRealtimeMessage;
          if (!parsed || parsed.originId === INSTANCE_ORIGIN_ID) return;
          if (!parsed.channelKey || !Array.isArray(parsed.domains) || parsed.domains.length === 0) return;
          dispatchLocal(parsed.channelKey, {
            scope: parsed.scope,
            domains: parsed.domains,
            reason: parsed.reason,
            ts: parsed.ts || Date.now(),
          });
        } catch {
          // Abaikan payload malformed dari Redis
        }
      })
    ).catch(() => {
      redisSub = null;
    });
  } catch {
    redisPub = null;
    redisSub = null;
  }
}

function dispatchLocal(channelKey: string, event: RealtimeInvalidationEvent): void {
  const bucket = listenersByKey.get(channelKey);
  if (!bucket || bucket.size === 0) return;

  for (const listener of bucket) {
    try {
      listener(event);
    } catch {
      // Satu listener bermasalah tidak boleh memblokir listener lain
    }
  }
}

function flushBatch(channelKey: string): void {
  const batch = pendingBatches.get(channelKey);
  if (!batch) return;
  pendingBatches.delete(channelKey);

  const domains = Array.from(batch.domains);
  if (domains.length === 0) return;

  const event: RealtimeInvalidationEvent = {
    scope: batch.scope,
    domains,
    reason: batch.reason,
    ts: Date.now(),
  };

  dispatchLocal(channelKey, event);

  ensureRedisBridge();
  if (redisPub && typeof redisPub.publish === "function") {
    const wire: InternalRealtimeMessage = {
      ...event,
      channelKey,
      originId: INSTANCE_ORIGIN_ID,
    };
    Promise.resolve(redisPub.publish(REDIS_CHANNEL, JSON.stringify(wire))).catch(() => {
      // Best-effort: fallback in-process sudah terkirim
    });
  }
}

/**
 * Mendaftarkan listener pada channel tertentu (`owner:<uuid>` atau `admin`).
 * Mengembalikan `null` jika batas koneksi tercapai (proteksi RAM server 4 GB).
 */
export function subscribeRealtimeChannel(
  channelKey: string,
  listener: RealtimeListener
): (() => void) | null {
  if (!channelKey) return null;
  ensureRedisBridge();

  const existing = listenersByKey.get(channelKey);
  if (totalConnections >= MAX_GLOBAL_CONNECTIONS) return null;
  if (existing && existing.size >= MAX_CONNECTIONS_PER_KEY) return null;

  const bucket = existing ?? new Set<RealtimeListener>();
  bucket.add(listener);
  listenersByKey.set(channelKey, bucket);
  totalConnections += 1;

  let active = true;
  return () => {
    if (!active) return;
    active = false;
    const current = listenersByKey.get(channelKey);
    if (current) {
      current.delete(listener);
      if (current.size === 0) {
        listenersByKey.delete(channelKey);
      }
    }
    totalConnections = Math.max(0, totalConnections - 1);
  };
}

/**
 * Menjadwalkan publikasi invalidasi dengan coalescing singkat (150ms) agar
 * burst mutasi tidak membanjiri klien dengan re-fetch beruntun.
 */
export function publishRealtimeChannelEvent(params: {
  channelKey: string;
  scope: "owner" | "admin";
  domains: RealtimeDomain[];
  reason?: string;
  immediate?: boolean;
}): void {
  const { channelKey, scope, domains, reason, immediate } = params;
  if (!channelKey || !Array.isArray(domains) || domains.length === 0) return;

  const existing = pendingBatches.get(channelKey);
  if (existing) {
    for (const d of domains) existing.domains.add(d);
    if (reason) existing.reason = reason;
    if (immediate) {
      clearTimeout(existing.timer);
      flushBatch(channelKey);
    }
    return;
  }

  if (immediate) {
    const event: RealtimeInvalidationEvent = {
      scope,
      domains: Array.from(new Set(domains)),
      reason,
      ts: Date.now(),
    };
    dispatchLocal(channelKey, event);
    return;
  }

  const domainSet = new Set<RealtimeDomain>(domains);
  const timer = setTimeout(() => {
    flushBatch(channelKey);
  }, COALESCE_WINDOW_MS);

  pendingBatches.set(channelKey, {
    scope,
    domains: domainSet,
    reason,
    timer,
  });
}

export function getRealtimeBusStats(): {
  totalConnections: number;
  activeChannels: number;
} {
  return {
    totalConnections,
    activeChannels: listenersByKey.size,
  };
}

export function resetRealtimeBusForTests(): void {
  for (const batch of pendingBatches.values()) {
    clearTimeout(batch.timer);
  }
  pendingBatches.clear();
  listenersByKey.clear();
  totalConnections = 0;
}
