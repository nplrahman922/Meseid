import type { Tx } from "../../../db/client";
import { LexiconCacheLoader } from "../../chat/moderation/lexicon-cache.loader";
import type {
  ModerationLexiconRecord,
  UpsertModerationLexiconInput,
} from "../moderation-lexicon.types";

/**
 * Menambahkan atau memperbarui kata/frasa pada kamus moderasi global dan meng-invalidate cache.
 */
export async function upsertModerationLexiconAction(
  tx: Tx,
  input: UpsertModerationLexiconInput
): Promise<ModerationLexiconRecord> {
  const cleanTerm = input.term.trim().toLowerCase().replace(/\s+/g, " ");
  const isActive = input.is_active ?? true;
  const requiresAiCheck = input.requires_ai_check ?? false;
  const notes = input.notes?.trim() || null;

  const [record] = await tx<ModerationLexiconRecord[]>`
    INSERT INTO moderation_lexicons (term, category, is_active, requires_ai_check, source, notes)
    VALUES (${cleanTerm}, ${input.category}, ${isActive}, ${requiresAiCheck}, 'admin', ${notes})
    ON CONFLICT (term) DO UPDATE SET
      category = EXCLUDED.category,
      is_active = EXCLUDED.is_active,
      requires_ai_check = EXCLUDED.requires_ai_check,
      source = 'admin',
      notes = COALESCE(EXCLUDED.notes, moderation_lexicons.notes),
      updated_at = now()
    RETURNING id, term, category, is_active, requires_ai_check, source, notes, created_at, updated_at;
  `;

  await tx`
    INSERT INTO admin_audit_log (action, reason, metadata)
    VALUES (
      'UPSERT_MODERATION_LEXICON',
      'Admin menambah atau memperbarui kata kamus moderasi global',
      ${tx.json({
        term: cleanTerm,
        category: input.category,
        is_active: isActive,
        requires_ai_check: requiresAiCheck,
      })}
    );
  `;

  LexiconCacheLoader.invalidate();
  return record;
}
