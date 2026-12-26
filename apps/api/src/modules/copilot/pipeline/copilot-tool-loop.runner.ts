import { executeChatCompletion } from "../../../adapters/ai/client/gateway-client";
import type { AiMessage, AiChatResult } from "../../../adapters/ai/types";
import type { CopilotToolStep } from "../copilot.types";
import type { CopilotToolRuntimeContext, StagedMutationResult } from "../tools/tool.types";
import { buildOpenAiToolsPayload, getCopilotToolByName } from "../tools/tool.registry";
import { extractCopilotToolCalls } from "./copilot-fallback-json.parser";
import type { ResolvedCopilotRuntimeConfig } from "./copilot-model.resolver";

export interface StagedToolOutput {
  toolName: string;
  staged: StagedMutationResult;
}

export interface CopilotToolLoopResult {
  assistantReply: string;
  modelUsed: string;
  promptTokens: number;
  completionTokens: number;
  toolSteps: CopilotToolStep[];
  stagedProposals: StagedToolOutput[];
  touchedDomains: string[];
}

async function callWithFallback(
  runtime: ResolvedCopilotRuntimeConfig,
  messages: AiMessage[],
  tools: any[]
): Promise<AiChatResult> {
  try {
    return await executeChatCompletion({
      model: runtime.primaryModelId,
      providerConfig: runtime.primaryProvider,
      messages,
      tools,
      temperature: runtime.temperature,
      max_tokens: runtime.maxOutputTokens,
      timeout_ms: 35000,
    });
  } catch (primaryErr) {
    if (!runtime.fallbackProvider || !runtime.fallbackModelId) {
      throw primaryErr;
    }
    return await executeChatCompletion({
      model: runtime.fallbackModelId,
      providerConfig: runtime.fallbackProvider,
      messages,
      tools,
      temperature: runtime.temperature,
      max_tokens: runtime.maxOutputTokens,
      timeout_ms: 35000,
    });
  }
}

/**
 * Menjalankan siklus LLM + Tool Calling (maks runtime.maxToolIterations):
 * - Tier 1 (read) langsung dieksekusi & hasilnya dimasukkan kembali ke konteks LLM.
 * - Tier 2 (write) divalidasi + disiapkan sebagai staged proposal (belum menulis ke DB).
 */
export async function runCopilotToolLoop(params: {
  runtime: ResolvedCopilotRuntimeConfig;
  toolCtx: CopilotToolRuntimeContext;
  initialMessages: AiMessage[];
}): Promise<CopilotToolLoopResult> {
  const messages: AiMessage[] = [...params.initialMessages];
  const openAiTools = buildOpenAiToolsPayload();
  const toolSteps: CopilotToolStep[] = [];
  const stagedProposals: StagedToolOutput[] = [];
  const touchedDomains = new Set<string>();

  let promptTokens = 0;
  let completionTokens = 0;
  let modelUsed = params.runtime.primaryModelId;
  let finalReply = "";

  const maxIter = Math.max(1, Math.min(8, params.runtime.maxToolIterations));

  for (let step = 0; step < maxIter; step++) {
    const aiRes = await callWithFallback(params.runtime, messages, openAiTools);
    modelUsed = aiRes.model || modelUsed;
    promptTokens += Number(aiRes.usage?.prompt_tokens || 0);
    completionTokens += Number(aiRes.usage?.completion_tokens || 0);

    const calls = extractCopilotToolCalls(aiRes.tool_calls, aiRes.content);
    if (calls.length === 0) {
      finalReply = (aiRes.content || "").trim();
      break;
    }

    messages.push({
      role: "assistant",
      content: aiRes.content || "",
      tool_calls: aiRes.tool_calls,
    } as any);

    for (const call of calls) {
      const toolDef = getCopilotToolByName(call.name);
      if (!toolDef) {
        toolSteps.push({
          toolName: call.name,
          label: `Aksi '${call.name}' tidak diizinkan`,
          status: "error",
        });
        messages.push({
          role: "tool",
          tool_call_id: call.id,
          name: call.name,
          content: JSON.stringify({
            ok: false,
            error: "Tool tidak tersedia atau diblokir oleh kebijakan keamanan Meseid.",
          }),
        } as any);
        continue;
      }

      try {
        if (toolDef.tier === "read" && toolDef.executeRead) {
          const readRes = await toolDef.executeRead(params.toolCtx, call.args);
          touchedDomains.add(toolDef.targetDomain);
          toolSteps.push({
            toolName: toolDef.name,
            label: readRes.summary || toolDef.traceLabel,
            status: "done",
          });
          messages.push({
            role: "tool",
            tool_call_id: call.id,
            name: toolDef.name,
            content: JSON.stringify({ ok: true, data: readRes.data }),
          } as any);
        } else if (toolDef.tier === "write" && toolDef.stageMutation) {
          const staged = await toolDef.stageMutation(params.toolCtx, call.args);
          touchedDomains.add(staged.targetDomain);
          stagedProposals.push({ toolName: toolDef.name, staged });
          toolSteps.push({
            toolName: toolDef.name,
            label: `Usulan disiapkan: ${staged.summaryTitle}`,
            status: "staged",
          });
          messages.push({
            role: "tool",
            tool_call_id: call.id,
            name: toolDef.name,
            content: JSON.stringify({
              ok: true,
              stagedForOwnerApproval: true,
              summaryTitle: staged.summaryTitle,
              note: "Usulan perubahan sudah dibuat menjadi Kartu Pratinjau. Minta owner meninjau dan klik Terapkan Perubahan.",
            }),
          } as any);
        }
      } catch (toolErr: any) {
        const errMsg = toolErr?.message || "Gagal menjalankan tool.";
        toolSteps.push({
          toolName: toolDef.name,
          label: `${toolDef.traceLabel} gagal`,
          status: "error",
          detail: errMsg,
        });
        messages.push({
          role: "tool",
          tool_call_id: call.id,
          name: toolDef.name,
          content: JSON.stringify({ ok: false, error: errMsg }),
        } as any);
      }
    }
  }

  if (!finalReply) {
    finalReply =
      stagedProposals.length > 0
        ? `Saya sudah menyiapkan ${stagedProposals.length} usulan perubahan untuk akun ${params.toolCtx.businessName}. Silakan periksa kartu pratinjau di bawah lalu klik Terapkan Perubahan.`
        : "Permintaan Anda telah diproses.";
  }

  return {
    assistantReply: finalReply,
    modelUsed,
    promptTokens,
    completionTokens,
    toolSteps,
    stagedProposals,
    touchedDomains: Array.from(touchedDomains),
  };
}
