import type { Tx } from "../../../../db/client";
import { decryptBytes } from "../../../../lib/crypto";
import { executeChatCompletion } from "../../../../adapters/ai/client/gateway-client";
import type { AiProviderDriverType, AiProviderRuntimeConfig } from "../../../../adapters/ai/types";

async function countOtherActiveFreePresets(tx: Tx, excludePresetId: string): Promise<number> {
  const [row] = await tx<{ cnt: number }[]>`
    SELECT count(*)::int AS cnt
    FROM ai_model_presets mp
    LEFT JOIN ai_providers ap ON ap.id = mp.provider_id
    WHERE mp.id != ${excludePresetId}::uuid
      AND mp.tier_required = 'free'
      AND mp.is_active = true
      AND (mp.provider_id IS NULL OR ap.is_active = true);
  `;
  return Number(row?.cnt || 0);
}

export interface ProviderRateLimitHint {
  limitKind: "otpm" | "tpm" | "quota" | "max_tokens" | "rate_limit";
  detectedLimitTokens?: number;
  suggestedMaxTokens?: number;
  friendlyAdvice: string;
}

export function parseProviderRateLimitHint(
  errorMsg: string,
  currentMaxTokens: number
): ProviderRateLimitHint | null {
  const lower = errorMsg.toLowerCase();

  // Pola Groq / OpenAI-compat: "output tokens per minute (OTPM): Limit 1000, Requested 3581"
  const limitMatch = errorMsg.match(/Limit\s+(\d+)(?:,\s*Requested\s+(\d+))?/i);
  if (lower.includes("output tokens per minute") || lower.includes("otpm")) {
    const limitVal = limitMatch ? Number(limitMatch[1]) : undefined;
    const suggested = limitVal
      ? Math.max(256, Math.min(currentMaxTokens - 100, Math.floor(limitVal * 0.8)))
      : 800;
    return {
      limitKind: "otpm",
      detectedLimitTokens: limitVal,
      suggestedMaxTokens: suggested,
      friendlyAdvice: limitVal
        ? `Akun provider membatasi Output Token per Menit (OTPM) hanya ${limitVal.toLocaleString("id-ID")} token. Turunkan Max Output Token preset ke ≤ ${suggested.toLocaleString("id-ID")} agar chat tidak kena HTTP 429.`
        : `Output token melebihi batas OTPM Free Tier provider. Turunkan Max Output Token ke ${suggested}.`,
    };
  }

  if (lower.includes("tokens per minute") || lower.includes("tpm")) {
    const limitVal = limitMatch ? Number(limitMatch[1]) : undefined;
    const suggested = limitVal
      ? Math.max(256, Math.min(2000, Math.floor(limitVal * 0.2)))
      : 1024;
    return {
      limitKind: "tpm",
      detectedLimitTokens: limitVal,
      suggestedMaxTokens: suggested,
      friendlyAdvice: limitVal
        ? `Batas total token per menit (TPM) akun provider adalah ${limitVal.toLocaleString("id-ID")} token. Disarankan Max Output Token ≤ ${suggested.toLocaleString("id-ID")}.`
        : `Melebihi batas TPM akun provider. Kurangi Max Output Token atau tunggu 1 menit.`,
    };
  }

  if (lower.includes("http 402") || lower.includes("payment required") || lower.includes("insufficient")) {
    return {
      limitKind: "quota",
      friendlyAdvice:
        "Kuota gratis / saldo kredit pada akun provider API ini sudah habis (HTTP 402). Perlu top-up di provider atau ganti ke provider/model gratis lain.",
    };
  }

  if (lower.includes("max_tokens") || lower.includes("max_completion_tokens")) {
    const maxMatch = errorMsg.match(/(?:<=|at most|maximum(?:\s+of)?|limit(?:\s+is)?)\s*(\d+)/i);
    const limitVal = maxMatch ? Number(maxMatch[1]) : undefined;
    const suggested = limitVal ? Math.max(256, Math.floor(limitVal * 0.9)) : 2048;
    return {
      limitKind: "max_tokens",
      detectedLimitTokens: limitVal,
      suggestedMaxTokens: suggested,
      friendlyAdvice: limitVal
        ? `Provider membatasi parameter max_tokens maksimal ${limitVal.toLocaleString("id-ID")}. Turunkan ke ≤ ${suggested.toLocaleString("id-ID")}.`
        : "Parameter Max Output Token tidak diterima provider. Coba turunkan ke 2048 atau 1024.",
    };
  }

  if (lower.includes("http 429") || lower.includes("rate_limit") || lower.includes("resource_exhausted")) {
    return {
      limitKind: "rate_limit",
      suggestedMaxTokens: currentMaxTokens > 2048 ? 1024 : undefined,
      friendlyAdvice:
        "Provider menolak permintaan karena rate limit (HTTP 429). Tunggu beberapa detik atau kecilkan Max Output Token untuk menghemat jatah token/menit.",
    };
  }

  return null;
}

export async function toggleAdminPresetAction(
  tx: Tx,
  presetId: string,
  isActive: boolean,
  adminId?: string | null
) {
  const [target] = await tx<{ id: string; preset_code: string; tier_required: string }[]>`
    SELECT id, preset_code, tier_required FROM ai_model_presets WHERE id = ${presetId}::uuid LIMIT 1;
  `;
  if (!target) {
    throw new Error("Preset model AI tidak ditemukan.");
  }
  if (target.tier_required === "free" && !isActive) {
    const remainingFree = await countOtherActiveFreePresets(tx, target.id);
    if (remainingFree === 0) {
      throw new Error(
        "Minimal 1 preset model Gratis harus tetap aktif sebagai cadangan sistem. Aktifkan preset Gratis lain terlebih dahulu."
      );
    }
  }

  const [updated] = await tx<any[]>`
    UPDATE ai_model_presets
    SET is_active = ${Boolean(isActive)}, updated_at = NOW()
    WHERE id = ${presetId}::uuid
    RETURNING id, preset_code, display_name, is_active;
  `;

  await tx`
    INSERT INTO admin_audit_log (admin_id, action, reason, metadata)
    VALUES (
      ${adminId || null}::uuid,
      'TOGGLE_AI_PRESET',
      ${`Set preset ${updated.preset_code} active=${Boolean(isActive)}`},
      ${tx.json({ preset_id: updated.id, preset_code: updated.preset_code, is_active: Boolean(isActive) })}
    );
  `;

  return {
    id: String(updated.id),
    presetCode: String(updated.preset_code),
    displayName: String(updated.display_name),
    isActive: Boolean(updated.is_active),
  };
}

export async function deleteAdminPresetAction(
  tx: Tx,
  presetId: string,
  adminId?: string | null
) {
  const [target] = await tx<{ id: string; preset_code: string; model_id: string; tier_required: string; is_active: boolean }[]>`
    SELECT id, preset_code, model_id, tier_required, is_active FROM ai_model_presets WHERE id = ${presetId}::uuid LIMIT 1;
  `;
  if (!target) {
    throw new Error("Preset model AI tidak ditemukan.");
  }
  if (target.tier_required === "free" && target.is_active) {
    const remainingFree = await countOtherActiveFreePresets(tx, target.id);
    if (remainingFree === 0) {
      throw new Error(
        "Minimal 1 preset model Gratis aktif harus tersisa sebagai cadangan sistem. Tambahkan atau aktifkan preset Gratis lain sebelum menghapus preset ini."
      );
    }
  }

  const [usage] = await tx<{ cnt: number }[]>`
    SELECT fn_count_preset_usage(${target.preset_code}, ${target.model_id}) AS cnt;
  `;
  if (Number(usage?.cnt || 0) > 0) {
    throw new Error(
      `Preset masih dipakai oleh ${usage.cnt} konfigurasi Owner aktif. Nonaktifkan saja (toggle) agar chat Owner tidak terganggu.`
    );
  }

  await tx`DELETE FROM ai_model_presets WHERE id = ${presetId}::uuid;`;

  await tx`
    INSERT INTO admin_audit_log (admin_id, action, reason, metadata)
    VALUES (
      ${adminId || null}::uuid,
      'DELETE_AI_PRESET',
      ${`Delete AI preset ${target.preset_code}`},
      ${tx.json({ preset_id: target.id, preset_code: target.preset_code, model_id: target.model_id })}
    );
  `;

  return { id: target.id, presetCode: target.preset_code };
}

export async function testAdminPresetAction(
  tx: Tx,
  presetId: string,
  customPrompt?: string
) {
  const [row] = await tx<any[]>`
    SELECT mp.id, mp.preset_code, mp.display_name, mp.model_id, mp.temperature, mp.max_tokens,
           mp.tier_required, mp.timeout_ms, mp.supports_vision, mp.supports_audio, mp.supports_web_search,
           ap.provider_code, ap.driver_type, ap.base_url, ap.api_key_enc, ap.extra_headers
    FROM ai_model_presets mp
    LEFT JOIN ai_providers ap ON ap.id = mp.provider_id
    WHERE mp.id = ${presetId}::uuid
    LIMIT 1;
  `;
  if (!row) {
    throw new Error("Preset model AI tidak ditemukan.");
  }

  let providerConfig: AiProviderRuntimeConfig | undefined;
  if (row.base_url) {
    providerConfig = {
      providerCode: String(row.provider_code || ""),
      driverType: row.driver_type as AiProviderDriverType,
      baseUrl: String(row.base_url),
      apiKey: row.api_key_enc ? decryptBytes(row.api_key_enc) : null,
      extraHeaders:
        typeof row.extra_headers === "object" && row.extra_headers !== null ? row.extra_headers : {},
    };
  }

  const prompt =
    customPrompt?.trim() ||
    "Balas singkat dalam bahasa Indonesia (maks 1 kalimat) bahwa koneksi model AI Meseid berhasil.";
  const rawMaxTokens = Number(row.max_tokens || 1024);
  const testedMaxTokens =
    row.tier_required === "pro" ? Math.min(rawMaxTokens, 4000) : rawMaxTokens;
  const start = Date.now();

  try {
    const res = await executeChatCompletion({
      model: String(row.model_id),
      messages: [
        { role: "system", content: "Anda adalah asisten uji koneksi Meseid. Jawab singkat dan jelas." },
        { role: "user", content: prompt },
      ],
      temperature: Number(row.temperature ?? 0.2),
      max_tokens: testedMaxTokens,
      timeout_ms: Math.min(Number(row.timeout_ms || 25000), 30000),
      providerConfig,
    });

    const limitTokensNum = res.rateLimits?.limitTokens ? Number(res.rateLimits.limitTokens) : NaN;
    let rateLimitHint: ProviderRateLimitHint | null = null;
    if (Number.isFinite(limitTokensNum) && limitTokensNum > 0 && testedMaxTokens > limitTokensNum * 0.5) {
      const suggested = Math.max(512, Math.floor(limitTokensNum * 0.25));
      rateLimitHint = {
        limitKind: "tpm",
        detectedLimitTokens: limitTokensNum,
        suggestedMaxTokens: suggested,
        friendlyAdvice: `Limit akun provider hanya ${limitTokensNum.toLocaleString("id-ID")} token/menit, sementara Max Output Token preset saat ini ${testedMaxTokens.toLocaleString("id-ID")}. Pertimbangkan menurunkan ke ≤ ${suggested.toLocaleString("id-ID")} agar chat panjang tidak terkena HTTP 429.`,
      };
    }

    return {
      ok: true,
      presetId: String(row.id),
      presetCode: String(row.preset_code),
      displayName: String(row.display_name),
      modelId: String(row.model_id),
      providerCode: row.provider_code ? String(row.provider_code) : "vercel-env-default",
      testedMaxTokens,
      latencyMs: Date.now() - start,
      reply: res.content,
      usage: res.usage,
      rateLimits: res.rateLimits || null,
      rateLimitHint,
      error: null,
      modalities: {
        vision: Boolean(row.supports_vision),
        audio: Boolean(row.supports_audio),
        webSearch: Boolean(row.supports_web_search),
      },
    };
  } catch (err: any) {
    const errMsg = err?.message || "Uji prompt gagal";
    return {
      ok: false,
      presetId: String(row.id),
      presetCode: String(row.preset_code),
      displayName: String(row.display_name),
      modelId: String(row.model_id),
      providerCode: row.provider_code ? String(row.provider_code) : "vercel-env-default",
      testedMaxTokens,
      latencyMs: Date.now() - start,
      reply: "",
      usage: undefined,
      rateLimits: null,
      rateLimitHint: parseProviderRateLimitHint(errMsg, testedMaxTokens),
      error: errMsg,
      modalities: {
        vision: Boolean(row.supports_vision),
        audio: Boolean(row.supports_audio),
        webSearch: Boolean(row.supports_web_search),
      },
    };
  }
}
