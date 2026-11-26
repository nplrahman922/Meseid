import type { Tx } from "../../../../db/client";
import { deleteKbMediaBinary } from "../storage/kb-media-storage.helper";

/**
 * Operasi Delete satu lampiran gambar Knowledge Base & file fisiknya di disk.
 */
export async function deleteKbMediaAction(
  tx: Tx,
  ownerId: string,
  kbId: string,
  mediaId: string
): Promise<boolean> {
  const [deleted] = await tx<{ storage_key: string }[]>`
    DELETE FROM knowledge_base_media
    WHERE owner_id = ${ownerId}::uuid
      AND kb_id = ${kbId}::uuid
      AND id = ${mediaId}::uuid
    RETURNING storage_key;
  `;
  if (!deleted) return false;
  await deleteKbMediaBinary(ownerId, deleted.storage_key);
  return true;
}
