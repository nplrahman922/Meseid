import type { Tx } from "../../../../db/client";
import type { KnowledgeBaseMediaRecord } from "../kb.types";
import { readKbMediaBinary } from "../storage/kb-media-storage.helper";

/**
 * Operasi Read binary gambar entri Knowledge Base berdasarkan owner & media ID.
 */
export async function readKbMediaAction(
  tx: Tx,
  ownerId: string,
  kbId: string,
  mediaId: string
): Promise<{ record: KnowledgeBaseMediaRecord; bytes: Uint8Array } | null> {
  const [record] = await tx<KnowledgeBaseMediaRecord[]>`
    SELECT id, owner_id, kb_id, file_name, mime_type, storage_key, byte_size, alt_description, sort_order, created_at
    FROM knowledge_base_media
    WHERE owner_id = ${ownerId}::uuid
      AND kb_id = ${kbId}::uuid
      AND id = ${mediaId}::uuid
    LIMIT 1;
  `;
  if (!record) return null;
  const bytes = await readKbMediaBinary(ownerId, record.storage_key);
  return { record, bytes };
}
