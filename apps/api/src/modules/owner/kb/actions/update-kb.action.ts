import { Tx } from "../../../../db/client";
import { syncSingleKbSubPersonaLinks } from "../../personalisasi/sub-personas/helpers/sub-persona-kb-link.helper";
import { KnowledgeBaseRecord, UpdateKnowledgeBaseInput } from "../kb.types";

/**
 * Operasi Update artikel Knowledge Base berdasarkan ID.
 */
export async function updateKnowledgeBase(
  tx: Tx,
  ownerId: string,
  id: string,
  item: UpdateKnowledgeBaseInput
): Promise<KnowledgeBaseRecord | null> {
  const hasVisibility = item.visibility_scope !== undefined;
  const nextVisibility =
    item.visibility_scope === "sub_persona_only" ? "sub_persona_only" : "root";

  const [row] = await tx<KnowledgeBaseRecord[]>`
    UPDATE knowledge_base
    SET category = COALESCE(${item.category || null}, category),
        title = COALESCE(${item.title?.trim() || null}, title),
        content = COALESCE(${item.content?.trim() || null}, content),
        is_internal = CASE WHEN ${item.is_internal !== undefined} THEN ${item.is_internal} ELSE is_internal END,
        send_as_separate_bubble = CASE WHEN ${item.send_as_separate_bubble !== undefined} THEN ${item.send_as_separate_bubble} ELSE send_as_separate_bubble END,
        visibility_scope = CASE WHEN ${hasVisibility} THEN ${nextVisibility} ELSE visibility_scope END,
        updated_at = now()
    WHERE owner_id = ${ownerId}::uuid AND id = ${id}::uuid
    RETURNING id, owner_id, category, title, content, is_internal, send_as_separate_bubble, visibility_scope, created_at, updated_at;
  `;
  if (!row) return null;

  let subPersonaIds: string[] | undefined;
  if (Array.isArray(item.sub_persona_ids)) {
    subPersonaIds = await syncSingleKbSubPersonaLinks(
      tx,
      ownerId,
      row.id,
      Boolean(row.is_internal),
      item.sub_persona_ids
    );
  } else if (row.is_internal) {
    // Jika diubah menjadi internal, bersihkan tautan ke cabang admin secara fail-closed
    await tx`
      DELETE FROM sub_persona_kb_links l
      USING sub_personas sp
      WHERE l.sub_persona_id = sp.id
        AND l.owner_id = ${ownerId}::uuid
        AND l.kb_id = ${row.id}::uuid
        AND sp.parent_persona = 'admin';
    `;
  }

  return {
    ...row,
    ...(subPersonaIds !== undefined ? { sub_persona_ids: subPersonaIds } : {}),
  };
}
