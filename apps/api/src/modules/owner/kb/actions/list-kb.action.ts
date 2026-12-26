import { Tx } from "../../../../db/client";
import { KnowledgeBaseMediaRecord, KnowledgeBaseRecord } from "../kb.types";

/**
 * Operasi List Knowledge Base artikel untuk owner dengan filter opsional + metadata lampiran media.
 */
export async function listKnowledgeBase(
  tx: Tx,
  ownerId: string,
  filter?: { category?: string; is_internal?: boolean }
): Promise<KnowledgeBaseRecord[]> {
  const categoryFilter = filter?.category?.trim();
  const isInternalFilter = filter?.is_internal;

  const rows = await tx<KnowledgeBaseRecord[]>`
    SELECT id, owner_id, category, title, content, is_internal, send_as_separate_bubble, created_at, updated_at
    FROM knowledge_base
    WHERE owner_id = ${ownerId}::uuid
      AND (${categoryFilter ? tx`category = ${categoryFilter}` : tx`true`})
      AND (${isInternalFilter !== undefined ? tx`is_internal = ${isInternalFilter}` : tx`true`})
    ORDER BY created_at ASC;
  `;

  if (rows.length === 0) return rows;

  const regRows = await tx<{ exists: string | null }[]>`
    SELECT to_regclass('public.knowledge_base_media')::text AS exists;
  `;
  const hasMediaTable = Boolean(Array.isArray(regRows) && regRows[0]?.exists);
  const mediaRows = hasMediaTable
    ? await tx<KnowledgeBaseMediaRecord[]>`
        SELECT id, owner_id, kb_id, file_name, mime_type, storage_key, byte_size, alt_description, sort_order, created_at
        FROM knowledge_base_media
        WHERE owner_id = ${ownerId}::uuid
        ORDER BY sort_order ASC, created_at ASC;
      `
    : [];

  const mediaByKb = new Map<string, KnowledgeBaseMediaRecord[]>();
  if (Array.isArray(mediaRows)) {
    for (const m of mediaRows) {
      const list = mediaByKb.get(m.kb_id) || [];
      list.push(m);
      mediaByKb.set(m.kb_id, list);
    }
  }

  return rows.map((row) => ({
    ...row,
    media: mediaByKb.get(row.id) || [],
  }));
}
