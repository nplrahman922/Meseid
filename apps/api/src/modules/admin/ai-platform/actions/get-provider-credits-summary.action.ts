import type { Tx } from "../../../../db/client";
import { decryptBytes } from "../../../../lib/crypto";
import {
  detectProviderVendor,
  probeProviderLiveCredits,
  type ProviderCreditProbeResult,
} from "./probe-provider-credits.helper";

export interface AdminProviderCreditCard extends ProviderCreditProbeResult {
  id: string;
  providerCode: string;
  displayName: string;
  driverType: string;
  vendor: string;
  isActive: boolean;
  isBuiltInEnv: boolean;
  localRequests30d: number;
  localCostUsd30d: number;
  localTokens30d: number;
}

export async function getProviderCreditsSummaryAction(tx: Tx) {
  const [fxRow] = await tx<{ rate: string }[]>`
    SELECT rate::text FROM fx_rates
    WHERE base_currency = 'USD' AND quote_currency = 'IDR' AND is_valid = true
    ORDER BY fetched_at DESC
    LIMIT 1;
  `;
  const fxRateIdr = fxRow ? Number(fxRow.rate) : 16500;

  const dbProviders = await tx<any[]>`
    SELECT id, provider_code, display_name, driver_type, base_url, api_key_enc, is_active
    FROM ai_providers
    ORDER BY is_active DESC, display_name ASC;
  `;

  // Statistik pemakaian 30 hari dari token_usage_logs per grup vendor/model
  const usageRows = await tx<any[]>`
    SELECT
      model,
      count(*)::int AS reqs,
      COALESCE(SUM(total_tokens), 0)::bigint::text AS tokens,
      COALESCE(SUM(provider_cost_usd), 0)::numeric(18,6)::text AS cost_usd
    FROM token_usage_logs
    WHERE created_at >= now() - interval '30 days'
    GROUP BY model;
  `;

  const presetRows = await tx<{ model_id: string; provider_id: string | null }[]>`
    SELECT model_id, provider_id FROM ai_model_presets;
  `;
  const modelToProviderId = new Map<string, string>();
  for (const p of presetRows) {
    if (p.model_id && p.provider_id) {
      modelToProviderId.set(p.model_id, String(p.provider_id));
    }
  }

  const localByProviderId = new Map<string, { reqs: number; tokens: number; costUsd: number }>();
  let builtInVercelUsage = { reqs: 0, tokens: 0, costUsd: 0 };

  for (const row of usageRows) {
    const model = String(row.model || "");
    const reqs = Number(row.reqs || 0);
    const tokens = Number(row.tokens || 0);
    const costUsd = Number(row.cost_usd || 0);
    const matchedPid = modelToProviderId.get(model);
    if (matchedPid) {
      const cur = localByProviderId.get(matchedPid) || { reqs: 0, tokens: 0, costUsd: 0 };
      cur.reqs += reqs;
      cur.tokens += tokens;
      cur.costUsd = Number((cur.costUsd + costUsd).toFixed(6));
      localByProviderId.set(matchedPid, cur);
    } else {
      builtInVercelUsage.reqs += reqs;
      builtInVercelUsage.tokens += tokens;
      builtInVercelUsage.costUsd = Number((builtInVercelUsage.costUsd + costUsd).toFixed(6));
    }
  }

  const targets: Array<{
    id: string;
    providerCode: string;
    displayName: string;
    driverType: string;
    baseUrl: string;
    apiKey: string;
    isActive: boolean;
    isBuiltInEnv: boolean;
    local: { reqs: number; tokens: number; costUsd: number };
  }> = [];

  const hasVercelRow = dbProviders.some(
    (p) => detectProviderVendor(p.provider_code, p.driver_type, p.base_url) === "vercel"
  );
  const envVercelKey = (
    process.env.AI_PROVIDER_API_KEY ||
    process.env.AI_GATEWAY_API_KEY ||
    ""
  ).trim();

  if (!hasVercelRow && envVercelKey) {
    targets.push({
      id: "builtin-vercel-gateway",
      providerCode: "vercel_ai_gateway",
      displayName: "Vercel AI Gateway (Default)",
      driverType: "vercel_gateway",
      baseUrl: "https://ai-gateway.vercel.sh/v1",
      apiKey: envVercelKey,
      isActive: true,
      isBuiltInEnv: true,
      local: builtInVercelUsage,
    });
  }

  for (const p of dbProviders) {
    let key = "";
    try {
      key = p.api_key_enc ? decryptBytes(p.api_key_enc) : "";
    } catch {
      key = "";
    }
    if (!key && p.driver_type === "vercel_gateway") {
      key = envVercelKey;
    }
    const local = localByProviderId.get(String(p.id)) || { reqs: 0, tokens: 0, costUsd: 0 };
    targets.push({
      id: String(p.id),
      providerCode: String(p.provider_code),
      displayName: String(p.display_name),
      driverType: String(p.driver_type),
      baseUrl: String(p.base_url || ""),
      apiKey: key,
      isActive: Boolean(p.is_active),
      isBuiltInEnv: false,
      local,
    });
  }

  const providers: AdminProviderCreditCard[] = await Promise.all(
    targets.map(async (t) => {
      const probe = await probeProviderLiveCredits({
        providerCode: t.providerCode,
        driverType: t.driverType,
        baseUrl: t.baseUrl,
        apiKey: t.apiKey,
      });
      return {
        ...probe,
        id: t.id,
        providerCode: t.providerCode,
        displayName: t.displayName,
        driverType: t.driverType,
        vendor: detectProviderVendor(t.providerCode, t.driverType, t.baseUrl),
        isActive: t.isActive,
        isBuiltInEnv: t.isBuiltInEnv,
        localRequests30d: t.local.reqs,
        localCostUsd30d: t.local.costUsd,
        localTokens30d: t.local.tokens,
      };
    })
  );

  let totalLiveBalanceUsd = 0;
  let totalLiveUsedUsd = 0;
  let liveBalanceProvidersCount = 0;

  for (const p of providers) {
    if (p.balanceUsd !== null && p.currency === "USD") {
      totalLiveBalanceUsd += p.balanceUsd;
      liveBalanceProvidersCount += 1;
    }
    if (p.totalUsedUsd !== null && p.currency === "USD") {
      totalLiveUsedUsd += p.totalUsedUsd;
    }
  }

  return {
    fxRateIdr,
    checkedAt: new Date().toISOString(),
    totals: {
      totalLiveBalanceUsd: Number(totalLiveBalanceUsd.toFixed(6)),
      totalLiveUsedUsd: Number(totalLiveUsedUsd.toFixed(6)),
      liveBalanceProvidersCount,
      totalProvidersCount: providers.length,
    },
    providers,
  };
}
