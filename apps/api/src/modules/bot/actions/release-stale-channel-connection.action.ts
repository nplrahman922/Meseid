import { withOwnerContext, withSystemContext } from "../../../db/client";

export interface ReleaseStaleChannelConnectionInput {
  channel: "whatsapp" | "telegram";
  externalAccountId: string;
  currentOwnerId: string;
}

/**
 * Menghapus baris channel_connections lama yang sudah terputus (status != 'connected')
 * milik owner lain agar INSERT/UPSERT owner baru tidak terbentur trigger immutability owner_id (P0001).
 *
 * Menggunakan SELECT pada meseid_system_ctx (least-privilege) lalu DELETE secara RLS-compliant
 * di bawah meseid_owner_ctx pemilik baris lama, sehingga tidak pernah memicu 42501 permission denied.
 */
export async function releaseStaleChannelConnectionAction(
  input: ReleaseStaleChannelConnectionInput
): Promise<number> {
  const externalId = (input.externalAccountId || "").trim();
  if (!externalId || !input.currentOwnerId) return 0;

  const staleRows = await withSystemContext(async (sysTx) => {
    return await sysTx<{ id: string; owner_id: string; user_id: string }[]>`
      SELECT cc.id, cc.owner_id, o.user_id
      FROM channel_connections cc
      JOIN owners o ON o.id = cc.owner_id
      WHERE cc.channel = ${input.channel}
        AND cc.external_account_id = ${externalId}
        AND cc.owner_id != ${input.currentOwnerId}::uuid
        AND cc.status != 'connected';
    `;
  });

  if (staleRows.length === 0) return 0;

  let deletedCount = 0;
  for (const row of staleRows) {
    await withOwnerContext(row.owner_id, row.user_id, async (ownerTx) => {
      await ownerTx`
        DELETE FROM channel_connections
        WHERE id = ${row.id}::uuid
          AND owner_id = ${row.owner_id}::uuid
          AND status != 'connected';
      `;
    });
    deletedCount += 1;
  }

  return deletedCount;
}
