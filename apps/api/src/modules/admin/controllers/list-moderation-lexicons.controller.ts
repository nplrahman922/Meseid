import { handleAdminOperationError, successResponse } from "../../../logs";
import type { AdminContext } from "../admin.controller";
import { listModerationLexiconsAction } from "../actions/list-moderation-lexicons.action";
import {
  VALID_GLOBAL_LEXICON_CATEGORIES,
  type GlobalLexiconCategory,
} from "../moderation-lexicon.types";

/**
 * Controller untuk GET /api/admin/moderation/lexicons
 */
export async function listModerationLexiconsController({
  runAdminTx,
  set,
  query,
}: AdminContext) {
  try {
    const rawCategory = query?.category as GlobalLexiconCategory | undefined;
    if (rawCategory && !VALID_GLOBAL_LEXICON_CATEGORIES.has(rawCategory)) {
      set.status = 400;
      return {
        error: "INVALID_CATEGORY",
        message: "Kategori wajib berupa 'sara', 'profanity', atau 'spam'.",
      };
    }

    const isActive =
      query?.is_active === "true"
        ? true
        : query?.is_active === "false"
        ? false
        : undefined;

    const lexicons = await runAdminTx(async (tx) => {
      return await listModerationLexiconsAction(tx, {
        category: rawCategory,
        isActive,
      });
    });

    return successResponse(
      { lexicons, total: lexicons.length },
      "Daftar kamus moderasi global"
    );
  } catch (err: any) {
    return handleAdminOperationError(set, "list_moderation_lexicons", err);
  }
}
