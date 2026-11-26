import { RedisClient } from "bun";
import { env } from "../../../config/env";
import type { Tx } from "../../../db/client";
import type { FxFetchFn, FxQuoteResult } from "../fx.types";
import { fetchLiveUsdIdrAction, isRateWithinBounds } from "./fetch-live-usd-idr.action";

let fxReadRedis: RedisClient | null = null;
function getFxReadRedis(): RedisClient | null {
  const url = process.env.REDIS_URL?.trim();
  if (!url) return null;
  if (!fxReadRedis) fxReadRedis = new RedisClient(url);
  return fxReadRedis;
}

/**
 * Menghitung nominal IDR final dibulatkan ke atas kelipatan `roundingStep` (default Rp 500)
 * setelah menambahkan buffer spread FX (default +2%).
 */
export function computeLockedIdrAmount(
  usdAmount: number,
  appliedRateIdr: number,
  roundingStepIdr: number = env.FX_ROUNDING_STEP_IDR
): number {
  if (!Number.isFinite(usdAmount) || usdAmount <= 0) return 0;
  const rawIdr = usdAmount * appliedRateIdr;
  const step = Math.max(100, roundingStepIdr || 500);
  return Math.ceil(rawIdr / step) * step;
}

/**
 * Mengambil kurs USD -> IDR aktif (Redis -> DB fresh -> Live FX Oracle) beserta buffer margin.
 */
export async function getEffectiveFxRateAction(
  tx: Tx,
  options?: { forceRefresh?: boolean; fetchFn?: FxFetchFn; skipRedis?: boolean }
): Promise<FxQuoteResult> {
  const fxBufferPct = Number.isFinite(env.FX_BUFFER_PCT) ? env.FX_BUFFER_PCT : 0;
  const roundingStepIdr = env.FX_ROUNDING_STEP_IDR || 500;

  let rawRate: number | null = null;
  let source = "seed";
  let fetchedAt = new Date().toISOString();

  if (!options?.forceRefresh && !options?.skipRedis) {
    try {
      const redis = getFxReadRedis();
      if (redis) {
        const cached = await redis.get("fx:usd_idr:latest");
        if (cached) {
          const parsed = JSON.parse(cached);
          if (isRateWithinBounds(Number(parsed.rate))) {
            rawRate = Number(parsed.rate);
            source = String(parsed.source || "redis");
            fetchedAt = String(parsed.fetchedAt || fetchedAt);
          }
        }
      }
    } catch {
      // Abaikan kegagalan Redis cache
    }
  }

  if (rawRate === null) {
    const [latest] = await tx<{ rate: string | number; source: string; fetched_at: Date }[]>`
      SELECT rate, source, fetched_at FROM fx_rates
      WHERE base_currency = 'USD' AND quote_currency = 'IDR' AND is_valid = true
      ORDER BY fetched_at DESC LIMIT 1;
    `;
    const isFresh = latest && Date.now() - new Date(latest.fetched_at).getTime() < 6 * 3600 * 1000;

    if (!options?.forceRefresh && isFresh && isRateWithinBounds(Number(latest.rate))) {
      rawRate = Number(latest.rate);
      source = latest.source;
      fetchedAt = new Date(latest.fetched_at).toISOString();
    } else {
      const live = await fetchLiveUsdIdrAction(tx, { fetchFn: options?.fetchFn, skipRedis: options?.skipRedis });
      rawRate = live.rate;
      source = live.source;
      fetchedAt = new Date().toISOString();
    }
  }

  const appliedRateIdr = Math.round(rawRate * (1 + fxBufferPct) * 100) / 100;
  return {
    baseCurrency: "USD",
    quoteCurrency: "IDR",
    rawRateIdr: rawRate,
    fxBufferPct,
    appliedRateIdr,
    roundingStepIdr,
    source,
    fetchedAt,
  };
}
