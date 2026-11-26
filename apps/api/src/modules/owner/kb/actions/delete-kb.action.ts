import { Tx } from "../../../../db/client";
import { deleteKbMediaBinary } from "../storage/kb-media-storage.helper";

/**
 * Operasi Delete artikel Knowledge Base berdasarkan ID (termasuk pembersihan file media di disk).
 */
export async function deleteKnowledgeBase(
  tx: Tx,
  ownerId: string,
  id: string
): Promise<boolean> {
  const deletedMedia = await tx<{ storage_key: string }[]>`
    DELETE FROM knowledge_base_media
    WHERE owner_id = ${ownerId}::uuid AND kb_id = ${id}::uuid
    RETURNING storage_key;
  `;

  const result = await tx`
    DELETE FROM knowledge_base
    WHERE owner_id = ${ownerId}::uuid AND id = ${id}::uuid;
  `;

  if (result.count > 0 && Array.isArray(deletedMedia)) {
    for (const m of deletedMedia) {
      if (m?.storage_key) {
        await deleteKbMediaBinary(ownerId, m.storage_key);
      }
    }
  }
  return result.count > 0;
}
