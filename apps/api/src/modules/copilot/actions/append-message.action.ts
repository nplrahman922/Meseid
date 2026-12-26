import type { Tx } from "../../../db/client";
import type { CopilotMessageRecord, CopilotToolStep } from "../copilot.types";
import { parseJsonb } from "./copilot-jsonb.helper";

export interface AppendCopilotMessageInput {
  threadId: string;
  ownerId: string;
  role: "user" | "assistant" | "tool";
  content: string;
  toolSteps?: CopilotToolStep[];
  modelUsed?: string | null;
  promptTokens?: number;
  completionTokens?: number;
  updateThreadTitleIfDefault?: string;
  touchDomains?: string[];
}

/**
 * Menyimpan 1 pesan baru ke copilot_messages serta memperbarui timestamp & judul thread bila masih default.
 */
export async function appendCopilotMessageAction(
  tx: Tx,
  input: AppendCopilotMessageInput
): Promise<CopilotMessageRecord> {
  const stepsJson = JSON.stringify(input.toolSteps || []);
  const [row] = await tx<any[]>`
    INSERT INTO copilot_messages (
      thread_id, owner_id, role, content, tool_steps_json,
      model_used, prompt_tokens, completion_tokens
    )
    VALUES (
      ${input.threadId}::uuid,
      ${input.ownerId}::uuid,
      ${input.role},
      ${input.content},
      ${stepsJson}::jsonb,
      ${input.modelUsed || null},
      ${Math.max(0, Number(input.promptTokens || 0))},
      ${Math.max(0, Number(input.completionTokens || 0))}
    )
    RETURNING id, thread_id, role, content, tool_steps_json, model_used, prompt_tokens, completion_tokens, created_at;
  `;

  const nextTitle = input.updateThreadTitleIfDefault?.trim().slice(0, 72) || null;
  const domains =
    Array.isArray(input.touchDomains) && input.touchDomains.length > 0
      ? Array.from(new Set(input.touchDomains))
      : null;

  await tx`
    UPDATE copilot_threads
    SET
      title = CASE
        WHEN ${nextTitle !== null} AND title = 'Obrolan Baru' THEN ${nextTitle || "Obrolan Baru"}
        ELSE title
      END,
      last_domains = CASE
        WHEN ${domains !== null} THEN ${domains || []}::text[]
        ELSE last_domains
      END,
      updated_at = now()
    WHERE id = ${input.threadId}::uuid AND owner_id = ${input.ownerId}::uuid;
  `;

  return {
    id: String(row.id),
    threadId: String(row.thread_id),
    role: row.role,
    content: String(row.content || ""),
    toolSteps: parseJsonb<CopilotToolStep[]>(row.tool_steps_json, []),
    modelUsed: row.model_used ? String(row.model_used) : null,
    promptTokens: Number(row.prompt_tokens || 0),
    completionTokens: Number(row.completion_tokens || 0),
    createdAt: new Date(row.created_at).toISOString(),
    proposals: [],
  };
}
