import { describe, expect, it } from "bun:test";
import {
  fetchLiveUsdIdrAction,
  isRateWithinBounds,
} from "../../../src/modules/fx/actions/fetch-live-usd-idr.action";
import {
  computeLockedIdrAmount,
  getEffectiveFxRateAction,
} from "../../../src/modules/fx/actions/get-effective-fx-rate.action";

function createMockFxTx(prevRow?: { rate: number; source: string; fetched_at: Date }) {
  const inserted: any[] = [];
  const tx: any = async (strings: TemplateStringsArray, ...values: any[]) => {
    const sqlText = strings.join(" ");
    if (sqlText.includes("SELECT rate")) {
      return prevRow ? [prevRow] : [];
    }
    if (sqlText.includes("INSERT INTO fx_rates")) {
      inserted.push({ sqlText, values });
      return [];
    }
    return [];
  };
  tx.json = (v: any) => JSON.stringify(v);
  return { tx, inserted };
}

describe("FX Rate Oracle & IDR Locking Unit Suite", () => {
  it("isRateWithinBounds memvalidasi batas aman kurs USD/IDR (10.000 - 35.000)", () => {
    expect(isRateWithinBounds(16_500)).toBe(true);
    expect(isRateWithinBounds(10_000)).toBe(true);
    expect(isRateWithinBounds(35_000)).toBe(true);
    expect(isRateWithinBounds(9_999)).toBe(false);
    expect(isRateWithinBounds(50_000)).toBe(false);
    expect(isRateWithinBounds(Number.NaN)).toBe(false);
  });

  it("computeLockedIdrAmount membulatkan ke atas ke kelipatan rounding step (default Rp 500)", () => {
    expect(computeLockedIdrAmount(0, 16_500, 500)).toBe(0);
    expect(computeLockedIdrAmount(-5, 16_500, 500)).toBe(0);
    expect(computeLockedIdrAmount(1, 16_501, 500)).toBe(17_000);
    expect(computeLockedIdrAmount(2, 16_500, 500)).toBe(33_000);
    expect(computeLockedIdrAmount(1.5, 16_250, 1_000)).toBe(25_000);
  });

  it("fetchLiveUsdIdrAction melakukan failover ke penyedia kedua saat penyedia pertama gagal", async () => {
    const { tx, inserted } = createMockFxTx({ rate: 16_400, source: "seed", fetched_at: new Date() });
    let callIdx = 0;

    const res = await fetchLiveUsdIdrAction(tx, {
      skipRedis: true,
      fetchFn: (async () => {
        callIdx++;
        if (callIdx === 1) {
          return new Response("upstream down", { status: 503 });
        }
        return new Response(JSON.stringify({ rates: { IDR: 16_550.25 } }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }) as any,
    });

    expect(res.success).toBe(true);
    expect(res.rate).toBe(16_550.25);
    expect(res.source).toBe("frankfurter.dev");
    expect(inserted.length).toBe(1);
  });

  it("anomaly guard menolak lonjakan kurs >10% jika tidak dikonfirmasi penyedia lain", async () => {
    const { tx, inserted } = createMockFxTx({ rate: 16_000, source: "seed", fetched_at: new Date() });
    let callIdx = 0;

    const res = await fetchLiveUsdIdrAction(tx, {
      skipRedis: true,
      fetchFn: (async () => {
        callIdx++;
        if (callIdx === 1) {
          return new Response(JSON.stringify({ rates: { IDR: 22_000 } }), { status: 200 });
        }
        return new Response(JSON.stringify({ rates: { IDR: 16_100 }, usd: { idr: 16_100 } }), {
          status: 200,
        });
      }) as any,
    });

    expect(res.success).toBe(false);
    expect(res.anomalyRejected).toBe(true);
    expect(res.rate).toBe(16_000);
    expect(res.source).toBe("db-fallback-anomaly-guard");
    expect(inserted.length).toBe(1);
  });

  it("getEffectiveFxRateAction menggunakan kurs DB fresh tanpa memanggil API eksternal", async () => {
    const { tx } = createMockFxTx({
      rate: 16_600,
      source: "open.er-api.com",
      fetched_at: new Date(),
    });
    let fetchCalled = false;

    const quote = await getEffectiveFxRateAction(tx, {
      skipRedis: true,
      fetchFn: (async () => {
        fetchCalled = true;
        return new Response("{}", { status: 500 });
      }) as any,
    });

    expect(fetchCalled).toBe(false);
    expect(quote.rawRateIdr).toBe(16_600);
    expect(quote.source).toBe("open.er-api.com");
    expect(quote.appliedRateIdr).toBeGreaterThanOrEqual(16_600);
  });
});
