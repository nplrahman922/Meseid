import type { Tx } from "../../../db/client";
import type { AuthenticatedOwner } from "../../../middleware/auth";
import { publishOwnerRealtimeEvent, type OwnerRealtimeDomain } from "../../realtime";
import { getCopilotToolByName } from "../tools/tool.registry";
import type { CopilotProposalRecord } from "../copilot.types";
import { CopilotProposalError } from "./approve-proposal.action";
import { parseDiffPreview, parseJsonb } from "./copilot-jsonb.helper";

/**
 * Mengurungkan (Undo) perubahan yang sudah diterapkan menggunakan before_snapshot / after_snapshot,
 * lalu mengirim sinyal invalidasi SSE agar dashboard owner kembali sinkron.
 */
export async function revertCopilotProposalAction(
  tx: Tx,
  owner: AuthenticatedOwner,
  userId: string,
  proposalId: string
): Promise<{ proposal: CopilotProposalRecord; detailMessage: string }> {
  const [row] = await tx<any[]>`
    SELECT id, thread_id, message_id, owner_id, tool_name, target_domain, operation_kind,
           summary_title, diff_preview_json, before_snapshot_json, after_snapshot_json,
           status, expires_at, applied_at, created_at
    FROM copilot_action_proposals
    WHERE id = ${proposalId}::uuid AND owner_id = ${owner.id}::uuid
    FOR UPDATE;
  `;

  if (!row) {
    throw new CopilotProposalError("PROPOSAL_NOT_FOUND", "Riwayat perubahan tidak ditemukan.", 404);
  }
  if (row.status !== "applied") {
    throw new CopilotProposalError(
      "PROPOSAL_NOT_REVERTIBLE",
      `Hanya perubahan berstatus 'applied' yang dapat diurungkan (status saat ini: '${row.status}').`,
      409
    );
  }

  const tool = getCopilotToolByName(String(row.tool_name));
  if (!tool || !tool.revertMutation) {
    throw new CopilotProposalError(
      "TOOL_UNDO_NOT_SUPPORTED",
      "Aksi ini tidak mendukung fitur Undo otomatis.",
      400
    );
  }

  const reverted = await tool.revertMutation(
    {
      ownerId: owner.id,
      userId,
      businessName: owner.businessName,
      businessType: owner.businessType,
      timezone: owner.timezone,
      tx,
    },
    parseJsonb<Record<string, any> | null>(row.before_snapshot_json, null),
    parseJsonb<Record<string, any> | null>(row.after_snapshot_json, null)
  );

  const [updated] = await tx<any[]>`
    UPDATE copilot_action_proposals
    SET status = 'reverted', reverted_at = now(), updated_at = now()
    WHERE id = ${proposalId}::uuid AND owner_id = ${owner.id}::uuid
    RETURNING id, thread_id, message_id, tool_name, target_domain, operation_kind, summary_title,
              diff_preview_json, status, error_message, expires_at, applied_at, reverted_at, created_at;
  `;

  const domain = updated.target_domain as OwnerRealtimeDomain;
  publishOwnerRealtimeEvent(owner.id, [domain, "beranda"], "copilot_proposal_reverted", {
    immediate: true,
  });

  return {
    detailMessage: reverted.detailMessage,
    proposal: {
      id: String(updated.id),
      threadId: updated.thread_id ? String(updated.thread_id) : "",
      messageId: updated.message_id ? String(updated.message_id) : "",
      toolName: String(updated.tool_name),
      targetDomain: domain,
      operationKind: updated.operation_kind,
      summaryTitle: String(updated.summary_title),
      diffPreview: parseDiffPreview(
        updated.diff_preview_json,
        String(updated.target_domain),
        String(updated.operation_kind)
      ),
      status: updated.status,
      errorMessage: null,
      expiresAt: new Date(updated.expires_at).toISOString(),
      appliedAt: updated.applied_at ? new Date(updated.applied_at).toISOString() : null,
      revertedAt: updated.reverted_at ? new Date(updated.reverted_at).toISOString() : null,
      createdAt: new Date(updated.created_at).toISOString(),
    },
  };
}
