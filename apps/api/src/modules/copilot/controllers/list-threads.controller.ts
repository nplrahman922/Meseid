import type { Tx } from "../../../db/client";
import type { AuthenticatedOwner } from "../../../middleware/auth";
import { enforceProSubscriptionGuard } from "../../../middleware/require-pro-owner";
import { errorResponse, successResponse, type SetContext } from "../../../logs";
import { PRO_COPILOT_ERROR_MESSAGE } from "../copilot.types";
import { listCopilotThreadsAction } from "../actions/list-threads.action";

export async function listCopilotThreadsController(ctx: {
  owner: AuthenticatedOwner;
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  query?: { q?: string };
  set: SetContext;
}) {
  const proBlock = await enforceProSubscriptionGuard(ctx, PRO_COPILOT_ERROR_MESSAGE);
  if (proBlock) return proBlock;

  try {
    const threads = await ctx.runOwnerTx((tx) =>
      listCopilotThreadsAction(tx, ctx.owner.id, ctx.query?.q)
    );
    return successResponse({ threads }, "Riwayat obrolan Copilot berhasil dimuat");
  } catch (err: any) {
    return errorResponse(
      ctx.set,
      "LIST_COPILOT_THREADS_FAILED",
      err?.message || "Gagal memuat riwayat obrolan Copilot",
      500
    );
  }
}
