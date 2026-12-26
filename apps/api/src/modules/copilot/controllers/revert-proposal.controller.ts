import type { Tx } from "../../../db/client";
import type { AuthenticatedOwner, AuthenticatedUser } from "../../../middleware/auth";
import { enforceProSubscriptionGuard } from "../../../middleware/require-pro-owner";
import { errorResponse, successResponse, type SetContext } from "../../../logs";
import { isValidUuid } from "../../admin/actions/get-admin-owner-detail.action";
import { PRO_COPILOT_ERROR_MESSAGE } from "../copilot.types";
import { revertCopilotProposalAction } from "../actions/revert-proposal.action";
import { CopilotProposalError } from "../actions/approve-proposal.action";

export async function revertCopilotProposalController(ctx: {
  owner: AuthenticatedOwner;
  user: AuthenticatedUser;
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  params: { proposalId: string };
  set: SetContext;
}) {
  const proBlock = await enforceProSubscriptionGuard(ctx, PRO_COPILOT_ERROR_MESSAGE);
  if (proBlock) return proBlock;

  if (!isValidUuid(ctx.params.proposalId)) {
    return errorResponse(ctx.set, "INVALID_PROPOSAL_ID", "ID usulan tidak valid.", 400);
  }

  try {
    const result = await ctx.runOwnerTx((tx) =>
      revertCopilotProposalAction(tx, ctx.owner, ctx.user.id, ctx.params.proposalId)
    );
    return successResponse(result, result.detailMessage);
  } catch (err: any) {
    if (err instanceof CopilotProposalError) {
      return errorResponse(ctx.set, err.code, err.message, err.httpStatus);
    }
    return errorResponse(
      ctx.set,
      "REVERT_PROPOSAL_FAILED",
      err?.message || "Gagal mengurungkan perubahan",
      400
    );
  }
}
