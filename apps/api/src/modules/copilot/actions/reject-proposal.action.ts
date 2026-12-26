import type { Tx } from "../../../db/client";
import type { CopilotProposalRecord } from "../copilot.types";
import { CopilotProposalError } from "./approve-proposal.action";
import { parseDiffPreview } from "./copilot-jsonb.helper";

/**
 * Menolak / membatalkan proposal mutasi yang berstatus pending milik owner.
 */
export async function rejectCopilotProposalAction(
  tx: Tx,
  ownerId: string,
  proposalId: string
): Promise<CopilotProposalRecord> {
  const [row] = await tx<any[]>`
    SELECT id, status
    FROM copilot_action_proposals
    WHERE id = ${proposalId}::uuid AND owner_id = ${ownerId}::uuid
    FOR UPDATE;
  `;

  if (!row) {
    throw new CopilotProposalError("PROPOSAL_NOT_FOUND", "Usulan perubahan tidak ditemukan.", 404);
  }
  if (row.status !== "pending") {
    throw new CopilotProposalError(
      "PROPOSAL_ALREADY_PROCESSED",
      `Usulan perubahan ini sudah berstatus '${row.status}'.`,
      409
    );
  }

  const [updated] = await tx<any[]>`
    UPDATE copilot_action_proposals
    SET status = 'rejected', updated_at = now()
    WHERE id = ${proposalId}::uuid AND owner_id = ${ownerId}::uuid
    RETURNING id, thread_id, message_id, tool_name, target_domain, operation_kind, summary_title,
              diff_preview_json, status, error_message, expires_at, applied_at, reverted_at, created_at;
  `;

  return {
    id: String(updated.id),
    threadId: updated.thread_id ? String(updated.thread_id) : "",
    messageId: updated.message_id ? String(updated.message_id) : "",
    toolName: String(updated.tool_name),
    targetDomain: updated.target_domain,
    operationKind: updated.operation_kind,
    summaryTitle: String(updated.summary_title),
    diffPreview: parseDiffPreview(
      updated.diff_preview_json,
      String(updated.target_domain),
      String(updated.operation_kind)
    ),
    status: updated.status,
    errorMessage: updated.error_message ? String(updated.error_message) : null,
    expiresAt: new Date(updated.expires_at).toISOString(),
    appliedAt: updated.applied_at ? new Date(updated.applied_at).toISOString() : null,
    revertedAt: updated.reverted_at ? new Date(updated.reverted_at).toISOString() : null,
    createdAt: new Date(updated.created_at).toISOString(),
  };
}
