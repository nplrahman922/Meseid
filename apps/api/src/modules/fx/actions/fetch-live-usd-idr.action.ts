import { RedisClient } from "bun";
import type { Tx } from "../../../db/client";
import { createModuleLogger } from "../../../logs";
import type { FxFetchFn, FxSyncOutcome } from "../fx.types";

const fxLogger = createModuleLogger("fx-oracle");

const MIN_VALID_IDR = 10_000;
const MAX_VALID_IDR = 35_000;
const MAX_SINGLE_JUMP_RATIO = 0.1;

let fxRedis: RedisClient | null = null;
function getFxRedis(): RedisClient | null {
  const url = process.env.REDIS_URL?.trim();
  if (!url) return null;
  if (!fxRedis) fxRedis = new RedisClient(url);
  return fxRedis;
}

export function isRateWithinBounds(rate: number): boolean {
  return Number.isFinite(rate) && rate >= MIN_VALID_IDR && rate <= MAX_VALID_IDR;
}

async function fetchJsonWithTimeout(fetchFn: FxFetchFn, url: string, timeoutMs = 4500): Promise<any> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchFn(url, { signal: ctrl.signal, headers: { Accept: "application/json" } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

interface FxProviderDef {
  name: string;
  url: string;
  extract: (json: any) => number;
}

const FX_PROVIDERS: FxProviderDef[] = [
  { name: "open.er-api.com", url: "https://open.er-api.com/v6/latest/USD", extract: (j) => Number(j?.rates?.IDR) },
  { name: "frankfurter.dev", url: "https://api.frankfurter.dev/v1/latest?base=USD&symbols=IDR", extract: (j) => Number(j?.rates?.IDR) },
  {
    name: "fawazahmed0-jsdelivr",
    url: "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json",
    extract: (j) => Number(j?.usd?.idr),
  },
  {
    name: "fawazahmed0-pages",
    url: "https://latest.currency-api.pages.dev/v1/currencies/usd.json",
    extract: (j) => Number(j?.usd?.idr),
  },
];

/**
 * Mengambil kurs USD -> IDR dari penyedia publik tanpa API key + anomaly guard,
 * lalu menyimpannya ke PostgreSQL `fx_rates` dan cache Redis.
 */
export async function fetchLiveUsdIdrAction(
  tx: Tx,
  options?: { fetchFn?: FxFetchFn; skipRedis?: boolean }
): Promise<FxSyncOutcome> {
  const fetchFn = options?.fetchFn || fetch;
  const [prevRow] = await tx<{ rate: string | number }[]>`
    SELECT rate FROM fx_rates
    WHERE base_currency = 'USD' AND quote_currency = 'IDR' AND is_valid = true
    ORDER BY fetched_at DESC LIMIT 1;
  `;
  const prevRate = prevRow ? Number(prevRow.rate) : null;

  const samples: Array<{ source: string; rate: number }> = [];
  for (const provider of FX_PROVIDERS) {
    try {
      const json = await fetchJsonWithTimeout(fetchFn, provider.url);
      const rate = provider.extract(json);
      if (isRateWithinBounds(rate)) {
        samples.push({ source: provider.name, rate });
        // Primary sehat dan tidak melonjak ekstrem -> cukup 1 request kecuali ada lonjakan >10%
        if (!prevRate || Math.abs(rate - prevRate) / prevRate <= MAX_SINGLE_JUMP_RATIO) {
          break;
        }
      }
    } catch (err: any) {
      fxLogger.warn(`Penyedia kurs ${provider.name} gagal: ${err?.message || err}`);
    }
  }

  if (samples.length === 0) {
    return { success: false, rate: prevRate || 18273.21, source: "db-fallback", error: "Semua API FX gagal." };
  }

  let chosen = samples[0];
  if (prevRate && Math.abs(chosen.rate - prevRate) / prevRate > MAX_SINGLE_JUMP_RATIO) {
    const corroborated = samples.slice(1).some((s) => Math.abs(s.rate - chosen.rate) / chosen.rate <= 0.02);
    if (!corroborated) {
      fxLogger.warn(`Anomaly guard menolak lonjakan kurs ekstrem ${prevRate} -> ${chosen.rate} (${chosen.source})`);
      await tx`
        INSERT INTO fx_rates (base_currency, quote_currency, rate, source, is_valid, metadata)
        VALUES ('USD', 'IDR', ${chosen.rate}, ${chosen.source}, false, ${tx.json({ prevRate, reason: "anomaly_jump" })});
      `;
      return { success: false, rate: prevRate, source: "db-fallback-anomaly-guard", anomalyRejected: true };
    }
  }

  const roundedRate = Math.round(chosen.rate * 10000) / 10000;
  await tx`
    INSERT INTO fx_rates (base_currency, quote_currency, rate, source, is_valid)
    VALUES ('USD', 'IDR', ${roundedRate}, ${chosen.source}, true);
  `;

  if (!options?.skipRedis) {
    try {
      const redis = getFxRedis();
      if (redis) {
        await redis.set(
          "fx:usd_idr:latest",
          JSON.stringify({ rate: roundedRate, source: chosen.source, fetchedAt: new Date().toISOString() }),
          "EX",
          14400
        );
      }
    } catch {
      // Redis opsional pada test
    }
  }

  return { success: true, rate: roundedRate, source: chosen.source };
}
