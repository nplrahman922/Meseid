import type { Tx } from "../../../db/client";
import type { AuthenticatedOwner, AuthenticatedUser } from "../../../middleware/auth";
import { enforceProSubscriptionGuard } from "../../../middleware/require-pro-owner";
import { errorResponse, successResponse, type SetContext } from "../../../logs";
import { PRO_COPILOT_ERROR_MESSAGE } from "../copilot.types";
import { createCopilotThreadAction } from "../actions/create-thread.action";

export async function createCopilotThreadController(ctx: {
  owner: AuthenticatedOwner;
  user: AuthenticatedUser;
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  body?: { title?: string; activeTabHint?: string | null };
  set: SetContext;
}) {
  const proBlock = await enforceProSubscriptionGuard(ctx, PRO_COPILOT_ERROR_MESSAGE);
  if (proBlock) return proBlock;

  try {
    const thread = await ctx.runOwnerTx((tx) =>
      createCopilotThreadAction(tx, ctx.owner.id, ctx.user.id, {
        title: ctx.body?.title,
        activeTabHint: ctx.body?.activeTabHint,
      })
    );
    return successResponse({ thread }, "Obrolan baru berhasil dibuat");
  } catch (err: any) {
    return errorResponse(
      ctx.set,
      "CREATE_COPILOT_THREAD_FAILED",
      err?.message || "Gagal membuat obrolan baru",
      400
    );
  }
}
