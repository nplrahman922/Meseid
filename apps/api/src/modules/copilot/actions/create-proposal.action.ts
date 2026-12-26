import type { Tx } from "../../../db/client";
import type { CopilotProposalRecord } from "../copilot.types";
import type { StagedMutationResult } from "../tools/tool.types";
import { parseDiffPreview } from "./copilot-jsonb.helper";

export interface CreateCopilotProposalInput {
  threadId: string;
  messageId: string;
  ownerId: string;
  toolName: string;
  staged: StagedMutationResult;
  ttlMinutes: number;
}

/**
 * Menyimpan proposal mutasi Human-in-the-Loop ke copilot_action_proposals dengan masa berlaku TTL.
 */
export async function createCopilotProposalAction(
  tx: Tx,
  input: CreateCopilotProposalInput
): Promise<CopilotProposalRecord> {
  const ttlMs = Math.max(1, Math.min(120, input.ttlMinutes || 15)) * 60_000;
  const expiresAt = new Date(Date.now() + ttlMs);

  const [row] = await tx<any[]>`
    INSERT INTO copilot_action_proposals (
      thread_id, message_id, owner_id, tool_name, target_domain,
      operation_kind, summary_title, diff_preview_json, args_json,
      before_snapshot_json, status, expires_at
    )
    VALUES (
      ${input.threadId}::uuid,
      ${input.messageId}::uuid,
      ${input.ownerId}::uuid,
      ${input.toolName},
      ${input.staged.targetDomain},
      ${input.staged.operationKind},
      ${input.staged.summaryTitle},
      ${JSON.stringify(input.staged.diffPreview)}::jsonb,
      ${JSON.stringify(input.staged.sanitizedArgs)}::jsonb,
      ${input.staged.beforeSnapshot ? JSON.stringify(input.staged.beforeSnapshot) : null}::jsonb,
      'pending',
      ${expiresAt.toISOString()}::timestamptz
    )
    RETURNING id, thread_id, message_id, tool_name, target_domain, operation_kind, summary_title,
              diff_preview_json, status, error_message, expires_at, applied_at, reverted_at, created_at;
  `;

  return {
    id: String(row.id),
    threadId: String(row.thread_id),
    messageId: String(row.message_id),
    toolName: String(row.tool_name),
    targetDomain: row.target_domain,
    operationKind: row.operation_kind,
    summaryTitle: String(row.summary_title),
    diffPreview: parseDiffPreview(
      row.diff_preview_json,
      String(row.target_domain),
      String(row.operation_kind)
    ),
    status: row.status,
    errorMessage: row.error_message ? String(row.error_message) : null,
    expiresAt: new Date(row.expires_at).toISOString(),
    appliedAt: row.applied_at ? new Date(row.applied_at).toISOString() : null,
    revertedAt: row.reverted_at ? new Date(row.reverted_at).toISOString() : null,
    createdAt: new Date(row.created_at).toISOString(),
  };
}
