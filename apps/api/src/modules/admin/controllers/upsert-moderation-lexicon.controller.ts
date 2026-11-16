import { handleAdminOperationError, successResponse } from "../../../logs";
import type { AdminContext } from "../admin.controller";
import { upsertModerationLexiconAction } from "../actions/upsert-moderation-lexicon.action";
import {
  VALID_GLOBAL_LEXICON_CATEGORIES,
  type GlobalLexiconCategory,
} from "../moderation-lexicon.types";

/**
 * Controller untuk POST /api/admin/moderation/lexicons
 */
export async function upsertModerationLexiconController({
  runAdminTx,
  set,
  body,
}: AdminContext) {
  try {
    const rawTerm = typeof body?.term === "string" ? body.term.trim() : "";
    const category = body?.category as GlobalLexiconCategory | undefined;

    if (!rawTerm || rawTerm.length < 2) {
      set.status = 400;
      return {
        error: "INVALID_TERM",
        message: "Parameter term minimal 2 karakter.",
      };
    }

    if (!category || !VALID_GLOBAL_LEXICON_CATEGORIES.has(category)) {
      set.status = 400;
      return {
        error: "INVALID_CATEGORY",
        message: "Parameter category wajib berupa 'sara', 'profanity', atau 'spam'.",
      };
    }

    const record = await runAdminTx(async (tx) => {
      return await upsertModerationLexiconAction(tx, {
        term: rawTerm,
        category,
        is_active: body?.is_active !== undefined ? Boolean(body.is_active) : true,
        requires_ai_check:
          body?.requires_ai_check !== undefined ? Boolean(body.requires_ai_check) : false,
        notes: typeof body?.notes === "string" ? body.notes : undefined,
      });
    });

    return successResponse(
      { lexicon: record },
      `Kata '${record.term}' berhasil disimpan pada kategori '${record.category}'.`
    );
  } catch (err: any) {
    return handleAdminOperationError(set, "upsert_moderation_lexicon", err);
  }
}
