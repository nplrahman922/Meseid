import type { Tx } from "../../../db/client";
import type { AuthenticatedOwner } from "../../../middleware/auth";
import { publishOwnerRealtimeEvent, type OwnerRealtimeDomain } from "../../realtime";
import { getCopilotToolByName } from "../tools/tool.registry";
import type { CopilotProposalRecord } from "../copilot.types";
import { parseDiffPreview, parseJsonb } from "./copilot-jsonb.helper";

export class CopilotProposalError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly httpStatus: number
  ) {
    super(message);
  }
}

/**
 * Menyetujui & menerapkan proposal mutasi ke database (terisolasi dalam runOwnerTx + RLS),
 * menyimpan after_snapshot untuk Undo, serta mempublikasikan invalidasi SSE ke dashboard owner.
 */
export async function approveCopilotProposalAction(
  tx: Tx,
  owner: AuthenticatedOwner,
  userId: string,
  proposalId: string
): Promise<{ proposal: CopilotProposalRecord; detailMessage: string }> {
  const [row] = await tx<any[]>`
    SELECT id, thread_id, message_id, owner_id, tool_name, target_domain, operation_kind,
           summary_title, diff_preview_json, args_json, before_snapshot_json,
           status, expires_at, created_at
    FROM copilot_action_proposals
    WHERE id = ${proposalId}::uuid AND owner_id = ${owner.id}::uuid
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

  if (new Date(row.expires_at).getTime() < Date.now()) {
    await tx`
      UPDATE copilot_action_proposals
      SET status = 'expired', updated_at = now()
      WHERE id = ${proposalId}::uuid AND owner_id = ${owner.id}::uuid;
    `;
    throw new CopilotProposalError(
      "PROPOSAL_EXPIRED",
      "Usulan perubahan telah kedaluwarsa. Minta Asisten AI membuat usulan baru.",
      410
    );
  }

  const tool = getCopilotToolByName(String(row.tool_name));
  if (!tool || !tool.applyMutation) {
    throw new CopilotProposalError(
      "TOOL_NOT_SUPPORTED",
      "Aksi tool pada usulan ini tidak didukung.",
      400
    );
  }

  const applied = await tool.applyMutation(
    {
      ownerId: owner.id,
      userId,
      businessName: owner.businessName,
      businessType: owner.businessType,
      timezone: owner.timezone,
      tx,
    },
    parseJsonb<Record<string, any>>(row.args_json, {}),
    parseJsonb<Record<string, any> | null>(row.before_snapshot_json, null)
  );

  const [updated] = await tx<any[]>`
    UPDATE copilot_action_proposals
    SET status = 'applied',
        after_snapshot_json = ${applied.afterSnapshot ? JSON.stringify(applied.afterSnapshot) : null}::jsonb,
        applied_at = now(),
        error_message = NULL,
        updated_at = now()
    WHERE id = ${proposalId}::uuid AND owner_id = ${owner.id}::uuid
    RETURNING id, thread_id, message_id, tool_name, target_domain, operation_kind, summary_title,
              diff_preview_json, status, error_message, expires_at, applied_at, reverted_at, created_at;
  `;

  const domain = updated.target_domain as OwnerRealtimeDomain;
  publishOwnerRealtimeEvent(owner.id, [domain, "beranda"], "copilot_proposal_applied", {
    immediate: true,
  });

  return {
    detailMessage: applied.detailMessage,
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
