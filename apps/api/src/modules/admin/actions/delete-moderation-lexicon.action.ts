import type { Tx } from "../../../db/client";
import { LexiconCacheLoader } from "../../chat/moderation/lexicon-cache.loader";

/**
 * Menghapus entri kata dari kamus moderasi global dan membersihkan cache memori.
 */
export async function deleteModerationLexiconAction(
  tx: Tx,
  id: string
): Promise<{ id: string; term: string } | null> {
  const [deleted] = await tx<{ id: string; term: string }[]>`
    DELETE FROM moderation_lexicons
    WHERE id = ${id}::uuid
    RETURNING id, term;
  `;

  if (!deleted) return null;

  await tx`
    INSERT INTO admin_audit_log (action, reason, metadata)
    VALUES (
      'DELETE_MODERATION_LEXICON',
      'Admin menghapus kata dari kamus moderasi global',
      ${tx.json({ id: deleted.id, term: deleted.term })}
    );
  `;

  LexiconCacheLoader.invalidate();
  return deleted;
}
