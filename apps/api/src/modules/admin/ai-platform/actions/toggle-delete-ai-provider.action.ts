import type { Tx } from "../../../../db/client";
import { invalidateDbProviderCache } from "../../../../adapters/ai/client/db-provider-resolver";

export async function toggleAiProviderAction(
  tx: Tx,
  providerId: string,
  isActive: boolean,
  adminId?: string | null
) {
  const [updated] = await tx<any[]>`
    UPDATE ai_providers
    SET is_active = ${Boolean(isActive)}, updated_at = NOW()
    WHERE id = ${providerId}::uuid
    RETURNING id, provider_code, display_name, is_active;
  `;

  if (!updated) {
    throw new Error("Provider AI tidak ditemukan.");
  }

  await tx`
    INSERT INTO admin_audit_log (admin_id, action, reason, metadata)
    VALUES (
      ${adminId || null}::uuid,
      'TOGGLE_AI_PROVIDER',
      ${`Set provider ${updated.provider_code} active=${Boolean(isActive)}`},
      ${tx.json({ provider_id: updated.id, provider_code: updated.provider_code, is_active: Boolean(isActive) })}
    );
  `;

  invalidateDbProviderCache();

  return {
    id: String(updated.id),
    providerCode: String(updated.provider_code),
    displayName: String(updated.display_name),
    isActive: Boolean(updated.is_active),
  };
}

export async function deleteAiProviderAction(
  tx: Tx,
  providerId: string,
  adminId?: string | null
) {
  const [linked] = await tx<{ cnt: number }[]>`
    SELECT count(*)::int AS cnt FROM ai_model_presets WHERE provider_id = ${providerId}::uuid;
  `;
  if (Number(linked?.cnt || 0) > 0) {
    throw new Error(
      `Provider masih terhubung ke ${linked.cnt} preset model. Alihkan atau hapus preset tersebut terlebih dahulu.`
    );
  }

  const [deleted] = await tx<any[]>`
    DELETE FROM ai_providers
    WHERE id = ${providerId}::uuid
    RETURNING id, provider_code, display_name;
  `;
  if (!deleted) {
    throw new Error("Provider AI tidak ditemukan.");
  }

  await tx`
    INSERT INTO admin_audit_log (admin_id, action, reason, metadata)
    VALUES (
      ${adminId || null}::uuid,
      'DELETE_AI_PROVIDER',
      ${`Delete AI provider ${deleted.provider_code}`},
      ${tx.json({ provider_id: deleted.id, provider_code: deleted.provider_code })}
    );
  `;

  invalidateDbProviderCache();

  return { id: String(deleted.id), providerCode: String(deleted.provider_code) };
}
