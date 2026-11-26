import type { Tx } from "../../../../db/client";
import { encryptBytes } from "../../../../lib/crypto";
import { maskApiKeyHint } from "../ai-platform.types";

export interface MigrateEnvGatewayResult {
  providerId: string | null;
  providerCreated: boolean;
  linkedPresetsCount: number;
}

/**
 * Memigrasikan kredensial Vercel AI Gateway dari .env (jika ada) dan seluruh preset
 * bawaan yang sebelumnya memiliki provider_id = NULL agar tercatat resmi di tabel ai_providers.
 * Idempoten — aman dijalankan berulang kali.
 */
export async function migrateEnvGatewayToDbAction(
  tx: Tx,
  rawEnvApiKey?: string,
  baseUrl = "https://ai-gateway.vercel.sh/v1"
): Promise<MigrateEnvGatewayResult> {
  const cleanKey = (rawEnvApiKey || "").trim();
  const cleanBaseUrl = baseUrl.trim().replace(/\/+$/, "");

  const [nullPresets] = await tx<{ cnt: number }[]>`
    SELECT count(*)::int AS cnt FROM ai_model_presets WHERE provider_id IS NULL;
  `;
  const hasOrphanPresets = Number(nullPresets?.cnt || 0) > 0;

  let [existing] = await tx<{ id: string; api_key_enc: Buffer | null }[]>`
    SELECT id, api_key_enc
    FROM ai_providers
    WHERE driver_type = 'vercel_gateway' OR provider_code = 'vercel-gateway'
    ORDER BY created_at ASC
    LIMIT 1;
  `;

  let providerCreated = false;
  if (!existing && (cleanKey || hasOrphanPresets)) {
    const enc = cleanKey ? encryptBytes(cleanKey) : null;
    const hint = cleanKey ? maskApiKeyHint(cleanKey) : null;
    [existing] = await tx<{ id: string; api_key_enc: Buffer | null }[]>`
      INSERT INTO ai_providers (
        provider_code, display_name, driver_type, base_url,
        api_key_enc, api_key_hint, extra_headers, is_active
      )
      VALUES (
        'vercel-gateway',
        'Vercel AI Gateway',
        'vercel_gateway',
        ${cleanBaseUrl},
        ${enc},
        ${hint},
        ${tx.json({})},
        ${Boolean(cleanKey)}
      )
      RETURNING id, api_key_enc;
    `;
    providerCreated = true;
  } else if (existing && !existing.api_key_enc && cleanKey) {
    const enc = encryptBytes(cleanKey);
    const hint = maskApiKeyHint(cleanKey);
    await tx`
      UPDATE ai_providers
      SET api_key_enc = ${enc},
          api_key_hint = ${hint},
          updated_at = NOW()
      WHERE id = ${existing.id}::uuid;
    `;
  }

  let linkedPresetsCount = 0;
  if (existing?.id && hasOrphanPresets) {
    const updated = await tx<{ id: string }[]>`
      UPDATE ai_model_presets
      SET provider_id = ${existing.id}::uuid,
          updated_at = NOW()
      WHERE provider_id IS NULL
      RETURNING id;
    `;
    linkedPresetsCount = updated.length;
  }

  return {
    providerId: existing?.id ? String(existing.id) : null,
    providerCreated,
    linkedPresetsCount,
  };
}
