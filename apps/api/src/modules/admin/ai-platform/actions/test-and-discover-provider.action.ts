import type { Tx } from "../../../../db/client";
import { env } from "../../../../config/env";
import { decryptBytes } from "../../../../lib/crypto";
import type { DiscoveredProviderModel } from "../ai-platform.types";

async function loadProviderCredentials(tx: Tx, providerId: string) {
  const [row] = await tx<any[]>`
    SELECT id, provider_code, display_name, driver_type, base_url, api_key_enc, extra_headers
    FROM ai_providers
    WHERE id = ${providerId}::uuid
    LIMIT 1;
  `;
  if (!row) {
    throw new Error("Provider AI tidak ditemukan.");
  }

  let apiKey = "";
  if (row.api_key_enc) {
    apiKey = decryptBytes(row.api_key_enc);
  } else if (row.driver_type === "vercel_gateway") {
    apiKey = env.AI_PROVIDER_API_KEY || "";
  }

  const extraHeaders: Record<string, string> =
    typeof row.extra_headers === "object" && row.extra_headers !== null ? row.extra_headers : {};

  return {
    id: String(row.id),
    providerCode: String(row.provider_code),
    driverType: String(row.driver_type),
    baseUrl: String(row.base_url).replace(/\/+$/, ""),
    apiKey,
    extraHeaders,
  };
}

export async function testAiProviderAction(tx: Tx, providerId: string) {
  const cred = await loadProviderCredentials(tx, providerId);
  const start = Date.now();
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...cred.extraHeaders,
  };
  if (cred.apiKey) {
    headers.Authorization = `Bearer ${cred.apiKey}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  let status: "healthy" | "error" = "error";
  let latencyMs = 0;
  let errorMsg: string | null = null;
  let modelsCount = 0;

  try {
    const res = await fetch(`${cred.baseUrl}/models`, {
      method: "GET",
      headers,
      signal: controller.signal,
    });
    latencyMs = Date.now() - start;

    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      errorMsg = `HTTP ${res.status}: ${txt.slice(0, 200)}`;
    } else {
      const json = (await res.json().catch(() => ({}))) as any;
      const list = Array.isArray(json?.data) ? json.data : Array.isArray(json) ? json : [];
      modelsCount = list.length;
      status = "healthy";
    }
  } catch (err: any) {
    latencyMs = Date.now() - start;
    errorMsg = err?.name === "AbortError" ? "Timeout > 12 detik" : err?.message || "Koneksi gagal";
  } finally {
    clearTimeout(timer);
  }

  await tx`
    UPDATE ai_providers
    SET last_tested_at = NOW(),
        last_test_status = ${status},
        last_test_latency_ms = ${latencyMs},
        last_test_error = ${errorMsg},
        updated_at = NOW()
    WHERE id = ${providerId}::uuid;
  `;

  return {
    providerId: cred.id,
    providerCode: cred.providerCode,
    status,
    latencyMs,
    modelsCount,
    error: errorMsg,
  };
}

export async function discoverProviderModelsAction(
  tx: Tx,
  providerId: string
): Promise<{
  providerCode: string;
  totalRawCount: number;
  models: DiscoveredProviderModel[];
}> {
  const cred = await loadProviderCredentials(tx, providerId);
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...cred.extraHeaders,
  };
  if (cred.apiKey) {
    headers.Authorization = `Bearer ${cred.apiKey}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);

  try {
    const res = await fetch(`${cred.baseUrl}/models`, {
      method: "GET",
      headers,
      signal: controller.signal,
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      throw new Error(`Provider mengembalikan HTTP ${res.status}: ${txt.slice(0, 180)}`);
    }
    const json = (await res.json()) as any;
    const rawList: any[] = Array.isArray(json?.data)
      ? json.data
      : Array.isArray(json?.models)
      ? json.models
      : Array.isArray(json)
      ? json
      : [];

    const validItems = rawList.filter((item) => {
      if (!item || typeof item.id !== "string" || item.id.trim().length === 0) return false;
      const lower = item.id.toLowerCase();
      // Kecualikan model khusus embedding yang tidak mendukung chat completion
      if (lower.includes("embedding") || lower.includes("embed-")) return false;
      const outMods: string[] = Array.isArray(item?.output_modalities)
        ? item.output_modalities
        : Array.isArray(item?.architecture?.output_modalities)
        ? item.architecture.output_modalities
        : Array.isArray(item?.modalities?.output)
        ? item.modalities.output
        : [];
      if (outMods.length > 0 && !outMods.includes("text")) return false;
      return true;
    });

    const models: DiscoveredProviderModel[] = validItems
      .slice(0, 2000)
      .map((item) => {
        const id = String(item.id).trim();
        const lower = id.toLowerCase();
        const inputMods: string[] = Array.isArray(item?.input_modalities)
          ? item.input_modalities
          : Array.isArray(item?.architecture?.input_modalities)
          ? item.architecture.input_modalities
          : Array.isArray(item?.modalities?.input)
          ? item.modalities.input
          : [];
        const supportedFeatures: string[] = Array.isArray(item?.supported_features)
          ? item.supported_features
          : [];

        const supportsVisionHint =
          inputMods.includes("image") ||
          lower.includes("vl") ||
          lower.includes("vision") ||
          lower.includes("omni") ||
          lower.includes("gemini") ||
          lower.includes("gpt-4o");
        const supportsAudioHint =
          inputMods.includes("audio") || lower.includes("omni") || lower.includes("whisper");
        const supportsReasoningHint =
          supportedFeatures.includes("reasoning") ||
          lower.includes("qwen3") ||
          lower.includes("r1") ||
          lower.includes("reasoning") ||
          lower.includes("thinking");

        const rawPromptPrice = Number(item?.pricing?.prompt ?? item?.pricing?.input ?? NaN);
        const rawCompletionPrice = Number(item?.pricing?.completion ?? item?.pricing?.output ?? NaN);
        const priceInputPer1mHint =
          Number.isFinite(rawPromptPrice) && rawPromptPrice >= 0
            ? Number((rawPromptPrice * 1_000_000).toFixed(4))
            : undefined;
        const priceOutputPer1mHint =
          Number.isFinite(rawCompletionPrice) && rawCompletionPrice >= 0
            ? Number((rawCompletionPrice * 1_000_000).toFixed(4))
            : undefined;

        const isFreeHint =
          lower.includes(":free") ||
          lower.endsWith("-free") ||
          (priceInputPer1mHint === 0 && priceOutputPer1mHint === 0);

        const maxOut = Number(
          item?.max_completion_tokens ||
            item?.max_output_length ||
            item?.top_provider?.max_completion_tokens ||
            item?.max_tokens ||
            0
        );

        return {
          id,
          name: String(item.name || id),
          ownedBy: item.owned_by ? String(item.owned_by) : undefined,
          contextWindow:
            Number(item.context_length || item.context_window || 0) || undefined,
          maxOutputTokens: maxOut > 0 ? maxOut : undefined,
          supportsVisionHint,
          supportsAudioHint,
          supportsReasoningHint,
          isFreeHint,
          priceInputPer1mHint,
          priceOutputPer1mHint,
        };
      })
      .sort((a, b) => {
        if (Boolean(a.isFreeHint) !== Boolean(b.isFreeHint)) {
          return a.isFreeHint ? -1 : 1;
        }
        return a.id.localeCompare(b.id);
      });

    return {
      providerCode: cred.providerCode,
      totalRawCount: rawList.length,
      models,
    };
  } finally {
    clearTimeout(timer);
  }
}
