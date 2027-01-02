import { Tx } from "../../../../db/client";
import { syncSingleKbSubPersonaLinks } from "../../personalisasi/sub-personas/helpers/sub-persona-kb-link.helper";
import { CreateKnowledgeBaseInput, KnowledgeBaseRecord } from "../kb.types";

/**
 * Operasi Create single Knowledge Base artikel baru.
 */
export async function createKnowledgeBase(
  tx: Tx,
  ownerId: string,
  item: CreateKnowledgeBaseInput
): Promise<KnowledgeBaseRecord> {
  const visibilityScope =
    item.visibility_scope === "sub_persona_only" ? "sub_persona_only" : "root";
  const isInternal = item.is_internal ?? false;

  const [row] = await tx<KnowledgeBaseRecord[]>`
    INSERT INTO knowledge_base (
      owner_id,
      category,
      title,
      content,
      is_internal,
      send_as_separate_bubble,
      visibility_scope
    )
    VALUES (
      ${ownerId}::uuid,
      ${item.category || 'faq'},
      ${item.title.trim()},
      ${item.content.trim()},
      ${isInternal},
      ${item.send_as_separate_bubble ?? false},
      ${visibilityScope}
    )
    RETURNING id, owner_id, category, title, content, is_internal, send_as_separate_bubble, visibility_scope, created_at, updated_at;
  `;

  let subPersonaIds: string[] = [];
  if (Array.isArray(item.sub_persona_ids)) {
    subPersonaIds = await syncSingleKbSubPersonaLinks(
      tx,
      ownerId,
      row.id,
      isInternal,
      item.sub_persona_ids
    );
  }

  return {
    ...row,
    visibility_scope: visibilityScope,
    sub_persona_ids: subPersonaIds,
  };
}
