import { handleAdminOperationError, successResponse } from "../../../logs";
import { deleteModerationLexiconAction } from "../actions/delete-moderation-lexicon.action";
import type { AdminLexiconParamContext } from "./toggle-moderation-lexicon.controller";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Controller untuk DELETE /api/admin/moderation/lexicons/:id
 */
export async function deleteModerationLexiconController({
  runAdminTx,
  set,
  params,
}: AdminLexiconParamContext) {
  try {
    const id = params?.id || "";
    if (!UUID_REGEX.test(id)) {
      set.status = 400;
      return { error: "INVALID_ID", message: "Format ID kata kamus tidak valid." };
    }

    const deleted = await runAdminTx(async (tx) => {
      return await deleteModerationLexiconAction(tx, id);
    });

    if (!deleted) {
      set.status = 404;
      return { error: "NOT_FOUND", message: "Kata kamus moderasi tidak ditemukan." };
    }

    return successResponse(
      { deleted },
      `Kata '${deleted.term}' berhasil dihapus dari kamus moderasi global.`
    );
  } catch (err: any) {
    return handleAdminOperationError(set, "delete_moderation_lexicon", err);
  }
}
