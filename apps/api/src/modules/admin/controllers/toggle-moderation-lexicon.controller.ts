import { handleAdminOperationError, successResponse } from "../../../logs";
import type { AdminContext } from "../admin.controller";
import { toggleModerationLexiconAction } from "../actions/toggle-moderation-lexicon.action";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface AdminLexiconParamContext extends AdminContext {
  params?: Record<string, string>;
}

/**
 * Controller untuk PATCH /api/admin/moderation/lexicons/:id/toggle
 */
export async function toggleModerationLexiconController({
  runAdminTx,
  set,
  params,
  body,
}: AdminLexiconParamContext) {
  try {
    const id = params?.id || "";
    if (!UUID_REGEX.test(id)) {
      set.status = 400;
      return { error: "INVALID_ID", message: "Format ID kata kamus tidak valid." };
    }

    if (typeof body?.is_active !== "boolean") {
      set.status = 400;
      return { error: "INVALID_BODY", message: "Parameter is_active (boolean) wajib diisi." };
    }

    const updated = await runAdminTx(async (tx) => {
      return await toggleModerationLexiconAction(tx, id, body.is_active);
    });

    if (!updated) {
      set.status = 404;
      return { error: "NOT_FOUND", message: "Kata kamus moderasi tidak ditemukan." };
    }

    return successResponse(
      { lexicon: updated },
      `Status kata '${updated.term}' diubah menjadi ${updated.is_active ? "aktif" : "non-aktif"}.`
    );
  } catch (err: any) {
    return handleAdminOperationError(set, "toggle_moderation_lexicon", err);
  }
}
