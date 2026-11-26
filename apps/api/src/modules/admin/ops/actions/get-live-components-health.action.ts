import type { Tx } from "../../../../db/client";
import { getAdminServicesHealth } from "../../actions/get-admin-services-health.action";
import type { AdminLiveComponentHealth, AdminSystemHealthRow } from "../ops.types";

function sumHealthByPrefixes(
  health24h: AdminSystemHealthRow[],
  prefixes: string[]
): { errors24h: number; warns24h: number; lastAt: string | null } {
  let errors24h = 0;
  let warns24h = 0;
  let lastAt: string | null = null;

  for (const row of health24h) {
    const comp = row.component.toLowerCase();
    const matched = prefixes.some((p) => comp === p || comp.startsWith(p));
    if (!matched) continue;
    if (row.level === "error" || row.level === "fatal") {
      errors24h += row.errorCount;
    } else if (row.level === "warn") {
      warns24h += row.errorCount;
    }
    if (row.lastOccurredAt && (!lastAt || row.lastOccurredAt > lastAt)) {
      lastAt = row.lastOccurredAt;
    }
  }
  return { errors24h, warns24h, lastAt };
}

export async function getLiveComponentsHealthAction(
  tx: Tx,
  health24h: AdminSystemHealthRow[]
): Promise<AdminLiveComponentHealth[]> {
  const dbStart = Date.now();
  const [fxRow] = await tx<{ rate: string; source: string | null; fetched_at: string }[]>`
    SELECT rate::text, source, fetched_at
    FROM fx_rates
    WHERE base_currency = 'USD' AND quote_currency = 'IDR' AND is_valid = true
    ORDER BY fetched_at DESC
    LIMIT 1;
  `;
  const dbLatencyMs = Date.now() - dbStart;

  const [aiRow] = await tx<{ providers_enabled: number; presets_enabled: number }[]>`
    SELECT
      (SELECT count(*)::int FROM ai_providers WHERE is_active = true) AS providers_enabled,
      (SELECT count(*)::int FROM ai_model_presets WHERE is_active = true) AS presets_enabled;
  `;

  const [aiCatRow] = await tx<{ total: number; enabled: number; last_sync: string | null }[]>`
    SELECT
      count(*)::int AS total,
      count(*) FILTER (WHERE enabled = true)::int AS enabled,
      max(updated_at) AS last_sync
    FROM ai_models;
  `;

  const [gRow] = await tx<{ connected: number; errors: number; last_updated: string | null }[]>`
    SELECT
      count(*) FILTER (WHERE status = 'connected')::int AS connected,
      count(*) FILTER (WHERE status = 'error')::int AS errors,
      max(updated_at) AS last_updated
    FROM google_connections;
  `;

  const [schedLogRow] = await tx<{ last_at: string | null }[]>`
    SELECT max(created_at) AS last_at
    FROM system_logs
    WHERE component = 'ai_scheduler';
  `;

  const services = await getAdminServicesHealth({
    dbLatencyMs,
    oracleMeta: {
      fxRateIdr: fxRow ? Number(fxRow.rate) : 0,
      fxSource: fxRow?.source || null,
      lastFxSyncAt: fxRow?.fetched_at ? new Date(fxRow.fetched_at).toISOString() : null,
      aiModelsTotal: Number(aiCatRow?.total || 0),
      aiModelsEnabled: Number(aiCatRow?.enabled || 0),
      lastAiCatalogSyncAt: aiCatRow?.last_sync ? new Date(aiCatRow.last_sync).toISOString() : null,
    },
  });

  const aiStats = sumHealthByPrefixes(health24h, ["ai-gateway", "chat-service", "ai"]);
  const botStats = sumHealthByPrefixes(health24h, ["bot-", "whatsapp", "telegram"]);
  const fxStats = sumHealthByPrefixes(health24h, ["fx-scheduler", "fx_oracle", "fx"]);
  const schedStats = sumHealthByPrefixes(health24h, ["ai_scheduler", "ai-scheduler"]);
  const googleStats = sumHealthByPrefixes(health24h, ["google-", "google_calendar"]);
  const reminderStats = sumHealthByPrefixes(health24h, ["schedule-reminder", "schedule_reminder"]);
  const apiStats = sumHealthByPrefixes(health24h, ["api-server", "system", "auth", "billing", "midtrans"]);

  const providersEnabled = Number(aiRow?.providers_enabled || 0);
  const presetsEnabled = Number(aiRow?.presets_enabled || 0);
  const gConnected = Number(gRow?.connected || 0);
  const gErrors = Number(gRow?.errors || 0);

  return [
    {
      id: "postgresql",
      label: "PostgreSQL & RLS",
      componentFilter: null,
      status: services.database.status,
      latencyMs: services.database.latencyMs,
      detail: `${services.database.detail} (${services.database.latencyMs ?? 0}ms)`,
      errors24h: apiStats.errors24h,
      warns24h: apiStats.warns24h,
      lastActivityAt: apiStats.lastAt,
    },
    {
      id: "redis",
      label: "Redis Cache & Session",
      componentFilter: null,
      status: services.redis.status,
      latencyMs: services.redis.latencyMs,
      detail:
        services.redis.status === "healthy"
          ? `PONG (${services.redis.latencyMs ?? 0}ms)`
          : services.redis.detail || "Degraded",
      errors24h: 0,
      warns24h: 0,
      lastActivityAt: null,
    },
    {
      id: "bot-gateway",
      label: "Bot Gateway (WA & TG)",
      componentFilter: "bot-gateway",
      status:
        services.botGateway.status !== "healthy"
          ? services.botGateway.status
          : botStats.errors24h > 0
            ? "degraded"
            : "healthy",
      latencyMs: services.botGateway.latencyMs,
      detail: services.botGateway.detail || "Online",
      errors24h: botStats.errors24h,
      warns24h: botStats.warns24h,
      lastActivityAt: botStats.lastAt,
    },
    {
      id: "ai-gateway",
      label: "AI Gateway & Presets",
      componentFilter: "ai-gateway-client",
      status:
        providersEnabled === 0
          ? "offline"
          : aiStats.errors24h > 0
            ? "degraded"
            : "healthy",
      latencyMs: null,
      detail: `${providersEnabled} provider · ${presetsEnabled} preset aktif`,
      errors24h: aiStats.errors24h,
      warns24h: aiStats.warns24h,
      lastActivityAt: aiStats.lastAt,
    },
    {
      id: "fx-oracle",
      label: "FX Oracle (USD/IDR)",
      componentFilter: "fx-scheduler",
      status:
        !fxRow
          ? "degraded"
          : fxStats.errors24h > 0
            ? "degraded"
            : "healthy",
      latencyMs: null,
      detail: fxRow
        ? `Rp ${Math.round(Number(fxRow.rate)).toLocaleString("id-ID")} (${fxRow.source || "oracle"})`
        : "Belum tersinkron",
      errors24h: fxStats.errors24h,
      warns24h: fxStats.warns24h,
      lastActivityAt: fxRow?.fetched_at ? new Date(fxRow.fetched_at).toISOString() : fxStats.lastAt,
    },
    {
      id: "ai-scheduler",
      label: "AI Catalog Scheduler",
      componentFilter: "ai_scheduler",
      status: schedStats.errors24h > 0 ? "degraded" : "healthy",
      latencyMs: null,
      detail: `${Number(aiCatRow?.enabled || 0)}/${Number(aiCatRow?.total || 0)} model aktif`,
      errors24h: schedStats.errors24h,
      warns24h: schedStats.warns24h,
      lastActivityAt: schedLogRow?.last_at ? new Date(schedLogRow.last_at).toISOString() : schedStats.lastAt,
    },
    {
      id: "google-sync",
      label: "Google Workspace Sync",
      componentFilter: "google-workspace",
      status: gErrors > 0 || googleStats.errors24h > 0 ? "degraded" : "healthy",
      latencyMs: null,
      detail: `${gConnected} tenant terhubung${gErrors > 0 ? ` · ${gErrors} error` : ""}`,
      errors24h: googleStats.errors24h,
      warns24h: googleStats.warns24h,
      lastActivityAt: gRow?.last_updated ? new Date(gRow.last_updated).toISOString() : googleStats.lastAt,
    },
    {
      id: "schedule-reminder",
      label: "Schedule & Reminder",
      componentFilter: "schedule-reminder-scheduler",
      status: reminderStats.errors24h > 0 ? "degraded" : "healthy",
      latencyMs: null,
      detail: reminderStats.errors24h > 0 ? `${reminderStats.errors24h} kegagalan (24j)` : "Worker 30s & 5m aktif",
      errors24h: reminderStats.errors24h,
      warns24h: reminderStats.warns24h,
      lastActivityAt: reminderStats.lastAt,
    },
  ];
}
