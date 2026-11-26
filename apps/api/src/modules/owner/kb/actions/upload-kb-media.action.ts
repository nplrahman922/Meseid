import type { Tx } from "../../../../db/client";
import type { KnowledgeBaseMediaRecord, UploadKbMediaInput } from "../kb.types";
import {
  MAX_KB_MEDIA_PER_ENTRY,
  deleteKbMediaBinary,
  saveKbMediaBinary,
} from "../storage/kb-media-storage.helper";

/**
 * Operasi Upload & lampirkan gambar ke satu entri Knowledge Base (maksimal 3 foto per entri).
 */
export async function uploadKbMediaAction(
  tx: Tx,
  ownerId: string,
  kbId: string,
  input: UploadKbMediaInput
): Promise<KnowledgeBaseMediaRecord> {
  const [kbEntry] = await tx<{ id: string }[]>`
    SELECT id FROM knowledge_base
    WHERE owner_id = ${ownerId}::uuid AND id = ${kbId}::uuid
    LIMIT 1;
  `;
  if (!kbEntry) {
    throw new Error("Artikel knowledge base tidak ditemukan.");
  }

  const existing = await tx<{ cnt: number }[]>`
    SELECT count(*)::int AS cnt
    FROM knowledge_base_media
    WHERE owner_id = ${ownerId}::uuid AND kb_id = ${kbId}::uuid;
  `;
  const count = Number(existing?.[0]?.cnt || 0);
  if (count >= MAX_KB_MEDIA_PER_ENTRY) {
    throw new Error(`Maksimal ${MAX_KB_MEDIA_PER_ENTRY} gambar per entri knowledge base.`);
  }

  const saved = await saveKbMediaBinary({
    ownerId,
    kbId,
    fileName: input.fileName,
    mimeType: input.mimeType,
    bytes: input.bytes,
  });

  try {
    const [row] = await tx<KnowledgeBaseMediaRecord[]>`
      INSERT INTO knowledge_base_media (
        owner_id, kb_id, file_name, mime_type, storage_key, byte_size, alt_description, sort_order
      )
      VALUES (
        ${ownerId}::uuid,
        ${kbId}::uuid,
        ${saved.safeFileName},
        ${saved.validMime},
        ${saved.storageKey},
        ${saved.byteSize},
        ${input.altDescription?.trim() || null},
        ${count}
      )
      RETURNING id, owner_id, kb_id, file_name, mime_type, storage_key, byte_size, alt_description, sort_order, created_at;
    `;
    return row;
  } catch (err) {
    await deleteKbMediaBinary(ownerId, saved.storageKey);
    throw err;
  }
}
