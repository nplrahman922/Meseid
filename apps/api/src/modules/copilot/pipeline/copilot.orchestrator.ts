import type { Tx } from "../../../db/client";
import type { AuthenticatedOwner } from "../../../middleware/auth";
import { getCopilotAvailabilityAction } from "../actions/get-copilot-availability.action";
import { getCopilotThreadDetailAction } from "../actions/get-thread-detail.action";
import { appendCopilotMessageAction } from "../actions/append-message.action";
import { createCopilotProposalAction } from "../actions/create-proposal.action";
import type { CopilotMessageRecord, CopilotProposalRecord } from "../copilot.types";
import {
  processCopilotAttachment,
  type CopilotAttachmentInput,
} from "./copilot-attachment.processor";
import { resolveCopilotRuntimeConfig } from "./copilot-model.resolver";
import { buildCopilotChatMessages } from "./copilot-context.builder";
import { runCopilotToolLoop } from "./copilot-tool-loop.runner";
import { recordCopilotTokenUsage } from "./copilot-usage.recorder";

export interface SendCopilotMessageResult {
  userMessage: CopilotMessageRecord;
  assistantMessage: CopilotMessageRecord;
  proposals: CopilotProposalRecord[];
  dailyRemaining: number;
}

/**
 * Facade orkestrator (< 100 baris) untuk 1 giliran percakapan Copilot Sidebar Owner Pro.
 */
export async function orchestrateCopilotMessage(params: {
  owner: AuthenticatedOwner;
  userId: string;
  threadId: string;
  content: string;
  activeTab?: string | null;
  attachment?: CopilotAttachmentInput;
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
}): Promise<SendCopilotMessageResult> {
  const cleanContent = params.content.trim();
  if (!cleanContent && !params.attachment) throw new Error("Pesan tidak boleh kosong.");

  const processedAtt = params.attachment
    ? await processCopilotAttachment({ ownerId: params.owner.id, attachment: params.attachment })
    : null;

  const storedUserContent = processedAtt
    ? cleanContent
      ? `${processedAtt.displayLabel}\n${cleanContent}`
      : `${processedAtt.displayLabel}\nTolong baca dan analisis isi lampiran ini.`
    : cleanContent;

  const llmUserText = processedAtt?.fencedDocumentText
    ? `${cleanContent || "Tolong baca dan analisis isi dokumen lampiran ini, lalu bantu sesuai kebutuhan bisnis saya."}\n\n${processedAtt.fencedDocumentText}`
    : cleanContent || "Tolong baca dan analisis gambar lampiran ini.";

  const runtime = await resolveCopilotRuntimeConfig();
  const prep = await params.runOwnerTx(async (tx) => {
    const status = await getCopilotAvailabilityAction(tx, params.owner.id);
    if (!status.isPro) throw new Error("PRO_REQUIRED");
    if (status.dailyRemaining <= 0) {
      throw new Error(`Batas harian Copilot (${status.dailyLimit} pesan/hari) telah tercapai.`);
    }
    const detail = await getCopilotThreadDetailAction(tx, params.owner.id, params.threadId);
    if (!detail) throw new Error("THREAD_NOT_FOUND");
    const userMsg = await appendCopilotMessageAction(tx, {
      threadId: params.threadId,
      ownerId: params.owner.id,
      role: "user",
      content: storedUserContent,
      updateThreadTitleIfDefault: storedUserContent,
    });
    return { detail, userMsg, remainingAfter: Math.max(0, status.dailyRemaining - 1) };
  });

  const startedAt = Date.now();
  const initialMessages = buildCopilotChatMessages({
    owner: params.owner,
    activeTab: params.activeTab || prep.detail.thread.activeTabHint,
    history: prep.detail.messages,
    latestUserMessage: llmUserText,
    latestImageAttachment: processedAtt?.imagePart,
  });

  const loopResult = await params.runOwnerTx((tx) =>
    runCopilotToolLoop({
      runtime,
      toolCtx: {
        ownerId: params.owner.id,
        userId: params.userId,
        businessName: params.owner.businessName,
        businessType: params.owner.businessType,
        timezone: params.owner.timezone,
        tx,
      },
      initialMessages,
    })
  );

  void recordCopilotTokenUsage({
    ownerId: params.owner.id,
    model: loopResult.modelUsed,
    promptTokens: loopResult.promptTokens,
    completionTokens: loopResult.completionTokens,
    latencyMs: Date.now() - startedAt,
  });

  const persisted = await params.runOwnerTx(async (tx) => {
    const assistantMsg = await appendCopilotMessageAction(tx, {
      threadId: params.threadId,
      ownerId: params.owner.id,
      role: "assistant",
      content: loopResult.assistantReply,
      toolSteps: loopResult.toolSteps,
      modelUsed: loopResult.modelUsed,
      promptTokens: loopResult.promptTokens,
      completionTokens: loopResult.completionTokens,
      touchDomains: loopResult.touchedDomains,
    });
    const proposals: CopilotProposalRecord[] = [];
    for (const item of loopResult.stagedProposals) {
      proposals.push(
        await createCopilotProposalAction(tx, {
          threadId: params.threadId,
          messageId: assistantMsg.id,
          ownerId: params.owner.id,
          toolName: item.toolName,
          staged: item.staged,
          ttlMinutes: runtime.proposalTtlMinutes,
        })
      );
    }
    assistantMsg.proposals = proposals;
    return { assistantMsg, proposals };
  });

  return {
    userMessage: prep.userMsg,
    assistantMessage: persisted.assistantMsg,
    proposals: persisted.proposals,
    dailyRemaining: prep.remainingAfter,
  };
}
