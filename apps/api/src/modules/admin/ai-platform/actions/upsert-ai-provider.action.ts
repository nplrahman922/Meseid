import type { Tx } from "../../../../db/client";
import { encryptBytes } from "../../../../lib/crypto";
import { validateProviderBaseUrl } from "../../../../lib/security-sanitize";
import { invalidateDbProviderCache } from "../../../../adapters/ai/client/db-provider-resolver";
import {
  ALLOWED_DRIVER_TYPES,
  maskApiKeyHint,
  sanitizeProviderCode,
  type AdminAiProviderItem,
  type UpsertAiProviderInput,
} from "../ai-platform.types";

function normalizeHeaders(raw?: Record<string, string>): Record<string, string> {
  if (!raw || typeof raw !== "object") return {};
  const clean: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    const key = k.trim();
    const val = typeof v === "string" ? v.trim() : "";
    if (key && val && key.toLowerCase() !== "authorization" && key.toLowerCase() !== "content-type") {
      clean[key] = val;
    }
  }
  return clean;
}

export async function upsertAiProviderAction(
  tx: Tx,
  input: UpsertAiProviderInput,
  adminId?: string | null
): Promise<AdminAiProviderItem> {
  const providerCode = sanitizeProviderCode(input.providerCode || "");
  if (!providerCode || providerCode.length < 2) {
    throw new Error("Kode provider wajib minimal 2 karakter (huruf kecil, angka, tanda hubung).");
  }

  const displayName = (input.displayName || "").trim();
  if (!displayName) {
    throw new Error("Nama tampilan provider wajib diisi.");
  }

  if (!ALLOWED_DRIVER_TYPES.includes(input.driverType)) {
    throw new Error(`Tipe driver provider '${input.driverType}' tidak didukung.`);
  }

  const baseUrl = validateProviderBaseUrl(input.baseUrl || "");

  const extraHeaders = normalizeHeaders(input.extraHeaders);
  const isActive = input.isActive !== undefined ? Boolean(input.isActive) : true;
  const trimmedKey = typeof input.apiKey === "string" ? input.apiKey.trim() : "";

  let row: any;
  if (input.id) {
    const [existing] = await tx<{ id: string; base_url: string; has_api_key: boolean }[]>`
      SELECT id, base_url, (api_key_enc IS NOT NULL) AS has_api_key
      FROM ai_providers
      WHERE id = ${input.id}::uuid
      LIMIT 1;
    `;
    if (!existing) {
      throw new Error("Provider AI tidak ditemukan.");
    }

    const existingBaseUrl = String(existing.base_url || "").trim().replace(/\/+$/, "");
    if (existingBaseUrl !== baseUrl && existing.has_api_key && !trimmedKey && !input.clearApiKey) {
      throw new Error(
        "Perubahan Base URL pada provider yang sudah memiliki API key wajib menyertakan API key baru atau mencentang hapus API key demi mencegah kebocoran kredensial."
      );
    }

    if (trimmedKey) {
      const enc = encryptBytes(trimmedKey);
      const hint = maskApiKeyHint(trimmedKey);
      [row] = await tx<any[]>`
        UPDATE ai_providers
        SET provider_code = ${providerCode},
            display_name = ${displayName},
            driver_type = ${input.driverType},
            base_url = ${baseUrl},
            api_key_enc = ${enc},
            api_key_hint = ${hint},
            extra_headers = ${tx.json(extraHeaders)},
            is_active = ${isActive},
            updated_at = NOW()
        WHERE id = ${input.id}::uuid
        RETURNING *, (api_key_enc IS NOT NULL) AS has_api_key;
      `;
    } else if (input.clearApiKey) {
      [row] = await tx<any[]>`
        UPDATE ai_providers
        SET provider_code = ${providerCode},
            display_name = ${displayName},
            driver_type = ${input.driverType},
            base_url = ${baseUrl},
            api_key_enc = NULL,
            api_key_hint = NULL,
            extra_headers = ${tx.json(extraHeaders)},
            is_active = ${isActive},
            updated_at = NOW()
        WHERE id = ${input.id}::uuid
        RETURNING *, (api_key_enc IS NOT NULL) AS has_api_key;
      `;
    } else {
      [row] = await tx<any[]>`
        UPDATE ai_providers
        SET provider_code = ${providerCode},
            display_name = ${displayName},
            driver_type = ${input.driverType},
            base_url = ${baseUrl},
            extra_headers = ${tx.json(extraHeaders)},
            is_active = ${isActive},
            updated_at = NOW()
        WHERE id = ${input.id}::uuid
        RETURNING *, (api_key_enc IS NOT NULL) AS has_api_key;
      `;
    }
  } else {
    const enc = trimmedKey ? encryptBytes(trimmedKey) : null;
    const hint = trimmedKey ? maskApiKeyHint(trimmedKey) : null;

    [row] = await tx<any[]>`
      INSERT INTO ai_providers (
        provider_code, display_name, driver_type, base_url,
        api_key_enc, api_key_hint, extra_headers, is_active
      )
      VALUES (
        ${providerCode}, ${displayName}, ${input.driverType}, ${baseUrl},
        ${enc}, ${hint}, ${tx.json(extraHeaders)}, ${isActive}
      )
      RETURNING *, (api_key_enc IS NOT NULL) AS has_api_key;
    `;
  }

  await tx`
    INSERT INTO admin_audit_log (admin_id, action, reason, metadata)
    VALUES (
      ${adminId || null}::uuid,
      ${input.id ? "UPDATE_AI_PROVIDER" : "CREATE_AI_PROVIDER"},
      ${`${input.id ? "Update" : "Create"} AI provider ${providerCode}`},
      ${tx.json({
        provider_id: row.id,
        provider_code: providerCode,
        driver_type: input.driverType,
        base_url: baseUrl,
        key_rotated: Boolean(trimmedKey),
        is_active: isActive,
      })}
    );
  `;

  invalidateDbProviderCache();

  return {
    id: String(row.id),
    providerCode: String(row.provider_code),
    displayName: String(row.display_name),
    driverType: row.driver_type,
    baseUrl: String(row.base_url),
    hasApiKey: Boolean(row.has_api_key),
    apiKeyHint: row.api_key_hint ? String(row.api_key_hint) : null,
    extraHeaders:
      typeof row.extra_headers === "object" && row.extra_headers !== null ? row.extra_headers : {},
    isActive: Boolean(row.is_active),
    presetCount: 0,
    lastTestedAt: row.last_tested_at ? new Date(row.last_tested_at).toISOString() : null,
    lastTestStatus: row.last_test_status || null,
    lastTestLatencyMs: typeof row.last_test_latency_ms === "number" ? row.last_test_latency_ms : null,
    lastTestError: row.last_test_error ? String(row.last_test_error) : null,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}
