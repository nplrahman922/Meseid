import type { Tx } from "../../../db/client";
import type {
  GlobalLexiconCategory,
  ModerationLexiconRecord,
} from "../moderation-lexicon.types";

/**
 * Mengambil daftar kata/frasa pada tabel kamus moderasi global (`moderation_lexicons`).
 */
export async function listModerationLexiconsAction(
  tx: Tx,
  filter?: { category?: GlobalLexiconCategory; isActive?: boolean }
): Promise<ModerationLexiconRecord[]> {
  if (filter?.category && typeof filter.isActive === "boolean") {
    return await tx<ModerationLexiconRecord[]>`
      SELECT id, term, category, is_active, requires_ai_check, source, notes, created_at, updated_at
      FROM moderation_lexicons
      WHERE category = ${filter.category} AND is_active = ${filter.isActive}
      ORDER BY category ASC, term ASC;
    `;
  }

  if (filter?.category) {
    return await tx<ModerationLexiconRecord[]>`
      SELECT id, term, category, is_active, requires_ai_check, source, notes, created_at, updated_at
      FROM moderation_lexicons
      WHERE category = ${filter.category}
      ORDER BY category ASC, term ASC;
    `;
  }

  if (typeof filter?.isActive === "boolean") {
    return await tx<ModerationLexiconRecord[]>`
      SELECT id, term, category, is_active, requires_ai_check, source, notes, created_at, updated_at
      FROM moderation_lexicons
      WHERE is_active = ${filter.isActive}
      ORDER BY category ASC, term ASC;
    `;
  }

  return await tx<ModerationLexiconRecord[]>`
    SELECT id, term, category, is_active, requires_ai_check, source, notes, created_at, updated_at
    FROM moderation_lexicons
    ORDER BY category ASC, term ASC;
  `;
}
