import type { Tx } from "../../../db/client";
import type { AuthenticatedOwner } from "../../../middleware/auth";
import { enforceProSubscriptionGuard } from "../../../middleware/require-pro-owner";
import { errorResponse, successResponse, type SetContext } from "../../../logs";
import { isValidUuid } from "../../admin/actions/get-admin-owner-detail.action";
import { PRO_COPILOT_ERROR_MESSAGE } from "../copilot.types";
import { rejectCopilotProposalAction } from "../actions/reject-proposal.action";
import { CopilotProposalError } from "../actions/approve-proposal.action";

export async function rejectCopilotProposalController(ctx: {
  owner: AuthenticatedOwner;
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
    const proposal = await ctx.runOwnerTx((tx) =>
      rejectCopilotProposalAction(tx, ctx.owner.id, ctx.params.proposalId)
    );
    return successResponse({ proposal }, "Usulan perubahan dibatalkan");
  } catch (err: any) {
    if (err instanceof CopilotProposalError) {
      return errorResponse(ctx.set, err.code, err.message, err.httpStatus);
    }
    return errorResponse(
      ctx.set,
      "REJECT_PROPOSAL_FAILED",
      err?.message || "Gagal membatalkan usulan perubahan",
      400
    );
  }
}
