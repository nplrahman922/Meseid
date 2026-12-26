import type { Tx } from "../../../db/client";
import type { AuthenticatedOwner } from "../../../middleware/auth";
import { enforceProSubscriptionGuard } from "../../../middleware/require-pro-owner";
import { errorResponse, successResponse, type SetContext } from "../../../logs";
import { isValidUuid } from "../../admin/actions/get-admin-owner-detail.action";
import { PRO_COPILOT_ERROR_MESSAGE } from "../copilot.types";
import { deleteCopilotThreadAction } from "../actions/delete-thread.action";

export async function deleteCopilotThreadController(ctx: {
  owner: AuthenticatedOwner;
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  params: { threadId: string };
  set: SetContext;
}) {
  const proBlock = await enforceProSubscriptionGuard(ctx, PRO_COPILOT_ERROR_MESSAGE);
  if (proBlock) return proBlock;

  if (!isValidUuid(ctx.params.threadId)) {
    return errorResponse(ctx.set, "INVALID_THREAD_ID", "ID obrolan tidak valid.", 400);
  }

  try {
    const deleted = await ctx.runOwnerTx((tx) =>
      deleteCopilotThreadAction(tx, ctx.owner.id, ctx.params.threadId)
    );
    if (!deleted) {
      return errorResponse(ctx.set, "THREAD_NOT_FOUND", "Obrolan tidak ditemukan.", 404);
    }
    return successResponse({ deleted: true }, "Obrolan berhasil dihapus");
  } catch (err: any) {
    return errorResponse(
      ctx.set,
      "DELETE_COPILOT_THREAD_FAILED",
      err?.message || "Gagal menghapus obrolan",
      500
    );
  }
}
