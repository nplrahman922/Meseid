import type { Tx } from "../../../../../db/client";

/**
 * Menghapus Sub-Persona milik owner.
 * Kontak/grup terkait otomatis kembali ke induknya berkat ON DELETE SET NULL pada channel_access_rules.
 */
export async function deleteSubPersonaAction(
  tx: Tx,
  ownerId: string,
  subPersonaId: string
): Promise<{ deleted: boolean; name?: string }> {
  const [deleted] = await tx<{ id: string; name: string }[]>`
    DELETE FROM sub_personas
    WHERE owner_id = ${ownerId}::uuid AND id = ${subPersonaId}::uuid
    RETURNING id, name;
  `;

  if (!deleted) return { deleted: false };
  return { deleted: true, name: deleted.name };
}
