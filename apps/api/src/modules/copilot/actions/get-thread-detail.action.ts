import type { Tx } from "../../../db/client";
import type {
  CopilotMessageRecord,
  CopilotProposalRecord,
  CopilotThreadSummary,
  CopilotToolStep,
} from "../copilot.types";
import { parseDiffPreview, parseJsonb } from "./copilot-jsonb.helper";

export interface CopilotThreadDetail {
  thread: CopilotThreadSummary;
  messages: CopilotMessageRecord[];
}

function mapProposalRow(r: any): CopilotProposalRecord {
  const expiresAtIso = new Date(r.expires_at).toISOString();
  const isExpired = r.status === "pending" && new Date(r.expires_at).getTime() < Date.now();
  return {
    id: String(r.id),
    threadId: String(r.thread_id),
    messageId: String(r.message_id),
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
    expiresAt: expiresAtIso,
    appliedAt: r.applied_at ? new Date(r.applied_at).toISOString() : null,
    revertedAt: r.reverted_at ? new Date(r.reverted_at).toISOString() : null,
    createdAt: new Date(r.created_at).toISOString(),
  };
}

/**
 * Mengambil detail lengkap 1 thread beserta seluruh pesan dan kartu proposal aksi terkait.
 */
export async function getCopilotThreadDetailAction(
  tx: Tx,
  ownerId: string,
  threadId: string
): Promise<CopilotThreadDetail | null> {
  const [threadRow] = await tx<any[]>`
    SELECT id, title, active_tab_hint, last_domains, created_at, updated_at
    FROM copilot_threads
    WHERE id = ${threadId}::uuid AND owner_id = ${ownerId}::uuid
    LIMIT 1;
  `;
  if (!threadRow) return null;

  const messageRows = await tx<any[]>`
    SELECT id, thread_id, role, content, tool_steps_json, model_used, prompt_tokens, completion_tokens, created_at
    FROM copilot_messages
    WHERE thread_id = ${threadId}::uuid AND owner_id = ${ownerId}::uuid
    ORDER BY created_at ASC;
  `;

  const proposalRows = await tx<any[]>`
    SELECT id, thread_id, message_id, tool_name, target_domain, operation_kind, summary_title,
           diff_preview_json, status, error_message, expires_at, applied_at, reverted_at, created_at
    FROM copilot_action_proposals
    WHERE thread_id = ${threadId}::uuid AND owner_id = ${ownerId}::uuid
    ORDER BY created_at ASC;
  `;

  const proposalsByMsg = new Map<string, CopilotProposalRecord[]>();
  for (const p of proposalRows) {
    const mapped = mapProposalRow(p);
    const list = proposalsByMsg.get(mapped.messageId) || [];
    list.push(mapped);
    proposalsByMsg.set(mapped.messageId, list);
  }

  return {
    thread: {
      id: String(threadRow.id),
      title: String(threadRow.title),
      activeTabHint: threadRow.active_tab_hint ? String(threadRow.active_tab_hint) : null,
      lastDomains: Array.isArray(threadRow.last_domains) ? threadRow.last_domains.map(String) : [],
      createdAt: new Date(threadRow.created_at).toISOString(),
      updatedAt: new Date(threadRow.updated_at).toISOString(),
    },
    messages: messageRows.map((m) => ({
      id: String(m.id),
      threadId: String(m.thread_id),
      role: m.role,
      content: String(m.content || ""),
      toolSteps: parseJsonb<CopilotToolStep[]>(m.tool_steps_json, []),
      modelUsed: m.model_used ? String(m.model_used) : null,
      promptTokens: Number(m.prompt_tokens || 0),
      completionTokens: Number(m.completion_tokens || 0),
      createdAt: new Date(m.created_at).toISOString(),
      proposals: proposalsByMsg.get(String(m.id)) || [],
    })),
  };
}
