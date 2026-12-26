import type { Tx } from "../../../db/client";
import { parseDiffPreview } from "../../copilot/actions/copilot-jsonb.helper";
import type { McpAuditProposalItem } from "../mcp-server.types";

/**
 * Mengambil riwayat mutasi & antrean proposal (baik dari Meseid MCP Server maupun Mesi Studio)
 * untuk ditampilkan di tab 'Riwayat & Undo' pada Mesi Studio.
 */
export async function listMcpAuditProposalsAction(
  tx: Tx,
  ownerId: string,
  opts?: { source?: string; status?: string; limit?: number }
): Promise<McpAuditProposalItem[]> {
  const limit = Math.min(100, Math.max(1, Number(opts?.limit) || 40));
  const sourceFilter =
    opts?.source === "mcp_server" || opts?.source === "copilot_ui" || opts?.source === "studio_ui"
      ? opts.source
      : null;
  const statusFilter =
    opts?.status &&
    ["pending", "applied", "rejected", "reverted", "expired", "failed"].includes(opts.status)
      ? opts.status
      : null;

  const rows = await tx<any[]>`
    SELECT id, thread_id, message_id, source, mcp_token_name, tool_name, target_domain,
           operation_kind, summary_title, diff_preview_json, status, error_message,
           expires_at, applied_at, reverted_at, created_at
    FROM copilot_action_proposals
    WHERE owner_id = ${ownerId}::uuid
      AND (${sourceFilter}::text IS NULL OR source = ${sourceFilter})
      AND (${statusFilter}::text IS NULL OR status = ${statusFilter})
    ORDER BY created_at DESC
    LIMIT ${limit};
  `;

  return rows.map((r) => {
    const isExpired = r.status === "pending" && new Date(r.expires_at).getTime() < Date.now();
    return {
      id: String(r.id),
      threadId: r.thread_id ? String(r.thread_id) : null,
      messageId: r.message_id ? String(r.message_id) : null,
      source: r.source || "copilot_ui",
      mcpTokenName: r.mcp_token_name ? String(r.mcp_token_name) : null,
      toolName: String(r.tool_name),
      targetDomain: r.target_domain,
      operationKind: r.operation_kind,
      summaryTitle: String(r.summary_title),
      diffPreview: parseDiffPreview(
        r.diff_preview_json,
        String(r.target_domain),
        String(r.operation_kind)
      ),
      status: isExpired ? "expired" : r.status,
      errorMessage: r.error_message ? String(r.error_message) : null,
      expiresAt: new Date(r.expires_at).toISOString(),
      appliedAt: r.applied_at ? new Date(r.applied_at).toISOString() : null,
      revertedAt: r.reverted_at ? new Date(r.reverted_at).toISOString() : null,
      createdAt: new Date(r.created_at).toISOString(),
    };
  });
}
