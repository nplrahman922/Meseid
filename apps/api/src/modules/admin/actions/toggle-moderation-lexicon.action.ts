import type { Tx } from "../../../db/client";
import { LexiconCacheLoader } from "../../chat/moderation/lexicon-cache.loader";
import type { ModerationLexiconRecord } from "../moderation-lexicon.types";

/**
 * Mengaktifkan atau menonaktifkan kata pada kamus moderasi global tanpa menghapus histori seed.
 */
export async function toggleModerationLexiconAction(
  tx: Tx,
  id: string,
  isActive: boolean
): Promise<ModerationLexiconRecord | null> {
  const [updated] = await tx<ModerationLexiconRecord[]>`
    UPDATE moderation_lexicons
    SET is_active = ${isActive},
        updated_at = now()
    WHERE id = ${id}::uuid
    RETURNING id, term, category, is_active, source, notes, created_at, updated_at;
  `;

  if (!updated) return null;

  await tx`
    INSERT INTO admin_audit_log (action, reason, metadata)
    VALUES (
      'TOGGLE_MODERATION_LEXICON',
      'Admin mengubah status aktif kata kamus moderasi global',
      ${tx.json({ id, term: updated.term, is_active: isActive })}
    );
  `;

  LexiconCacheLoader.invalidate();
  return updated;
}
