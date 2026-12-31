import type { Tx } from "../../../db/client";
import type { AuthenticatedOwner, AuthenticatedUser } from "../../../middleware/auth";
import { enforceProSubscriptionGuard } from "../../../middleware/require-pro-owner";
import { errorResponse, successResponse, type SetContext } from "../../../logs";
import { isValidUuid } from "../../admin/actions/get-admin-owner-detail.action";
import { PRO_COPILOT_ERROR_MESSAGE } from "../copilot.types";
import type { CopilotAttachmentInput } from "../pipeline/copilot-attachment.processor";
import { orchestrateCopilotMessage } from "../pipeline/copilot.orchestrator";

export async function sendCopilotMessageController(ctx: {
  owner: AuthenticatedOwner;
  user: AuthenticatedUser;
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  params: { threadId: string };
  body: { content: string; activeTab?: string | null; attachment?: CopilotAttachmentInput | null };
  set: SetContext;
}) {
  const proBlock = await enforceProSubscriptionGuard(ctx, PRO_COPILOT_ERROR_MESSAGE);
  if (proBlock) return proBlock;

  if (!isValidUuid(ctx.params.threadId)) {
    return errorResponse(ctx.set, "INVALID_THREAD_ID", "ID obrolan tidak valid.", 400);
  }

  try {
    const result = await orchestrateCopilotMessage({
      owner: ctx.owner,
      userId: ctx.user.id,
      threadId: ctx.params.threadId,
      content: ctx.body.content,
      activeTab: ctx.body.activeTab,
      attachment: ctx.body.attachment || undefined,
      runOwnerTx: ctx.runOwnerTx,
    });
    return successResponse(result, "Pesan Copilot berhasil diproses");
  } catch (err: any) {
    const msg = err?.message || "Gagal memproses pesan Copilot";
    if (msg === "PRO_REQUIRED") {
      return errorResponse(ctx.set, "PRO_REQUIRED", PRO_COPILOT_ERROR_MESSAGE, 403);
    }
    if (msg === "THREAD_NOT_FOUND") {
      return errorResponse(ctx.set, "THREAD_NOT_FOUND", "Obrolan tidak ditemukan.", 404);
    }
    return errorResponse(ctx.set, "COPILOT_MESSAGE_FAILED", msg, 400);
  }
}
