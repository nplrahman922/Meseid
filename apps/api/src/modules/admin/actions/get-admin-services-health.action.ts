import { RedisClient } from "bun";
import { env } from "../../../config/env";
import type { AdminOverviewServicesHealth, AdminServiceProbe } from "../admin-overview.types";

let healthRedisClient: RedisClient | null = null;

async function probeRedis(): Promise<AdminServiceProbe> {
  const url = process.env.REDIS_URL?.trim();
  if (!url) {
    return { status: "disabled", latencyMs: null, detail: "REDIS_URL tidak dikonfigurasi" };
  }

  const startedAt = Date.now();
  try {
    if (!healthRedisClient) {
      healthRedisClient = new RedisClient(url);
    }
    const pong = await Promise.race([
      healthRedisClient.send("PING", []),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("Redis ping timeout")), 1500)
      ),
    ]);
    return {
      status: String(pong).toUpperCase() === "PONG" ? "healthy" : "degraded",
      latencyMs: Date.now() - startedAt,
      detail: String(pong),
    };
  } catch (err: any) {
    return {
      status: "degraded",
      latencyMs: Date.now() - startedAt,
      detail: err?.message || "Gagal ping Redis",
    };
  }
}

async function probeBotGateway(): Promise<
  AdminServiceProbe & { whatsappActiveSessions?: number; telegramActiveBots?: number }
> {
  const baseUrl = (env.BOT_INTERNAL_URL || "").trim().replace(/\/+$/, "");
  if (!baseUrl) {
    return { status: "disabled", latencyMs: null, detail: "BOT_INTERNAL_URL kosong" };
  }

  const startedAt = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2500);
  try {
    const res = await fetch(`${baseUrl}/health`, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    const latencyMs = Date.now() - startedAt;
    if (!res.ok) {
      return {
        status: "degraded",
        latencyMs,
        detail: `HTTP ${res.status}`,
      };
    }
    const json = (await res.json()) as any;
    const waActive = Number(json?.whatsapp?.active_sessions ?? 0);
    const tgActive = Number(json?.telegram?.active_bots ?? 0);
    return {
      status: json?.status === "ok" ? "healthy" : "degraded",
      latencyMs,
      whatsappActiveSessions: waActive,
      telegramActiveBots: tgActive,
      detail: `${waActive} WA · ${tgActive} TG aktif`,
    };
  } catch (err: any) {
    return {
      status: "offline",
      latencyMs: Date.now() - startedAt,
      detail: err?.name === "AbortError" ? "Timeout >2.5s" : err?.message || "Tidak terjangkau",
    };
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Menguji kesehatan infrastruktur live (PostgreSQL latency, Redis ping, Bot Gateway /health)
 * dan menggabungkannya dengan metadata sinkronisasi FX Oracle serta katalog AI.
 */
export async function getAdminServicesHealth(params: {
  dbLatencyMs: number;
  oracleMeta: {
    fxRateIdr: number;
    fxSource: string | null;
    lastFxSyncAt: string | null;
    aiModelsTotal: number;
    aiModelsEnabled: number;
    lastAiCatalogSyncAt: string | null;
  };
}): Promise<AdminOverviewServicesHealth> {
  const [redis, botGateway] = await Promise.all([probeRedis(), probeBotGateway()]);

  return {
    database: {
      status: params.dbLatencyMs < 1500 ? "healthy" : "degraded",
      latencyMs: params.dbLatencyMs,
      detail: "PostgreSQL RLS aktif",
    },
    redis,
    botGateway,
    fxRateIdr: params.oracleMeta.fxRateIdr,
    fxSource: params.oracleMeta.fxSource,
    lastFxSyncAt: params.oracleMeta.lastFxSyncAt,
    aiModelsTotal: params.oracleMeta.aiModelsTotal,
    aiModelsEnabled: params.oracleMeta.aiModelsEnabled,
    lastAiCatalogSyncAt: params.oracleMeta.lastAiCatalogSyncAt,
  };
}
