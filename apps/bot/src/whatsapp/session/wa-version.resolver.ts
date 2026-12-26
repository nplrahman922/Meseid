import { whatsappLogger } from '../../logs';

export type WaVersionTuple = [number, number, number];

export interface WaVersionFetchers {
  fetchLatestWaWebVersion?: (
    options?: Record<string, unknown>
  ) => Promise<{ version: WaVersionTuple; isLatest?: boolean }>;
  fetchLatestBaileysVersion?: () => Promise<{ version: WaVersionTuple; isLatest?: boolean }>;
  defaultVersion?: WaVersionTuple;
}

export interface WaVersionResolverOptions {
  cacheTtlMs?: number;
  fallbackTtlMs?: number;
  fetchTimeoutMs?: number;
  nowFn?: () => number;
}

const DEFAULT_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 jam
const DEFAULT_FALLBACK_TTL_MS = 5 * 60 * 1000; // 5 menit jika web.whatsapp.com sementara gagal
const DEFAULT_FETCH_TIMEOUT_MS = 8_000;

function isValidVersionTuple(value: unknown): value is WaVersionTuple {
  return (
    Array.isArray(value) &&
    value.length === 3 &&
    value.every((part) => typeof part === 'number' && Number.isFinite(part) && part >= 0)
  );
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timeout (${timeoutMs}ms)`)), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Mengambil & meng-cache nomor versi protokol WhatsApp Web terbaru secara dinamis
 * langsung dari `web.whatsapp.com` (via `fetchLatestWaWebVersion` bawaan Baileys),
 * dengan single-flight lock dan invalidasi otomatis saat server WhatsApp menolak versi lama (405).
 */
export class WaVersionResolver {
  private cachedVersion: WaVersionTuple | undefined;
  private lastKnownGoodVersion: WaVersionTuple | undefined;
  private expiresAt = 0;
  private inflight: Promise<WaVersionTuple | undefined> | null = null;
  private readonly cacheTtlMs: number;
  private readonly fallbackTtlMs: number;
  private readonly fetchTimeoutMs: number;
  private readonly nowFn: () => number;

  constructor(options: WaVersionResolverOptions = {}) {
    this.cacheTtlMs = options.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS;
    this.fallbackTtlMs = options.fallbackTtlMs ?? DEFAULT_FALLBACK_TTL_MS;
    this.fetchTimeoutMs = options.fetchTimeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS;
    this.nowFn = options.nowFn ?? (() => Date.now());
  }

  /**
   * Menghapus kesegaran cache agar pemanggilan `resolve()` berikutnya wajib mengambil versi terbaru.
   */
  invalidate(reason?: string): void {
    this.cachedVersion = undefined;
    this.expiresAt = 0;
    whatsappLogger.warn(
      `Cache versi WhatsApp Web direset${reason ? ` (${reason})` : ''}. Koneksi berikutnya akan mengambil versi terbaru.`,
      { action: 'wa_version_cache_invalidated', reason }
    );
  }

  async resolve(
    fetchers: WaVersionFetchers,
    options?: { forceRefresh?: boolean }
  ): Promise<WaVersionTuple | undefined> {
    const now = this.nowFn();
    if (!options?.forceRefresh && this.cachedVersion && now < this.expiresAt) {
      return this.cachedVersion;
    }

    if (this.inflight) {
      return this.inflight;
    }

    const run = this.fetchFreshVersion(fetchers);
    this.inflight = run;
    try {
      return await run;
    } finally {
      if (this.inflight === run) {
        this.inflight = null;
      }
    }
  }

  private async fetchFreshVersion(
    fetchers: WaVersionFetchers
  ): Promise<WaVersionTuple | undefined> {
    // 1. Prioritas utama: versi live dari web.whatsapp.com
    if (typeof fetchers.fetchLatestWaWebVersion === 'function') {
      try {
        const res = await withTimeout(
          fetchers.fetchLatestWaWebVersion({}),
          this.fetchTimeoutMs,
          'fetchLatestWaWebVersion'
        );
        if (isValidVersionTuple(res?.version) && res.isLatest !== false) {
          this.cachedVersion = res.version;
          this.lastKnownGoodVersion = res.version;
          this.expiresAt = this.nowFn() + this.cacheTtlMs;
          whatsappLogger.info(
            `Versi protokol WhatsApp Web aktif: [${res.version.join(', ')}] (sumber: web.whatsapp.com).`,
            { action: 'wa_version_resolved', source: 'wa_web', version: res.version }
          );
          return res.version;
        }
      } catch (err: any) {
        whatsappLogger.warn(
          `Gagal mengambil versi live WhatsApp Web (${err?.message || 'unknown'}). Mencoba fallback...`,
          { action: 'wa_version_fetch_failed', source: 'wa_web' }
        );
      }
    }

    // 2. Fallback ke versi valid terakhir yang pernah berhasil diambil dari web.whatsapp.com
    if (this.lastKnownGoodVersion) {
      this.cachedVersion = this.lastKnownGoodVersion;
      this.expiresAt = this.nowFn() + this.fallbackTtlMs;
      return this.lastKnownGoodVersion;
    }

    // 3. Fallback sekunder ke fetchLatestBaileysVersion
    if (typeof fetchers.fetchLatestBaileysVersion === 'function') {
      try {
        const res = await withTimeout(
          fetchers.fetchLatestBaileysVersion(),
          this.fetchTimeoutMs,
          'fetchLatestBaileysVersion'
        );
        if (isValidVersionTuple(res?.version)) {
          this.cachedVersion = res.version;
          this.expiresAt = this.nowFn() + this.fallbackTtlMs;
          whatsappLogger.warn(
            `Menggunakan fallback versi Baileys [${res.version.join(', ')}].`,
            { action: 'wa_version_resolved', source: 'baileys_fallback', version: res.version }
          );
          return res.version;
        }
      } catch {
        // Lanjut ke defaultVersion
      }
    }

    return isValidVersionTuple(fetchers.defaultVersion) ? fetchers.defaultVersion : undefined;
  }
}

export const waVersionResolver = new WaVersionResolver();

export async function resolveWaWebVersion(
  baileysModule: any,
  options?: { forceRefresh?: boolean }
): Promise<WaVersionTuple | undefined> {
  return waVersionResolver.resolve(
    {
      fetchLatestWaWebVersion: baileysModule?.fetchLatestWaWebVersion,
      fetchLatestBaileysVersion: baileysModule?.fetchLatestBaileysVersion,
      defaultVersion: baileysModule?.DEFAULT_CONNECTION_CONFIG?.version,
    },
    options
  );
}

export function invalidateWaVersionCache(reason?: string): void {
  waVersionResolver.invalidate(reason);
}
