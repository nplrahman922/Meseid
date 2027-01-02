import { aiAdapter } from "../../../adapters/ai";
import { AiCotCleaner } from "../../../adapters/ai/sanitizer/ai-cot-cleaner";
import { guardrailService, type GuardrailValidationResult } from "../guardrail.service";
import { createModuleLogger } from "../../../logs";
import type { ExtractedChatResponse } from "../../../adapters/ai/types";
import type { RejectionReason } from "../../owner/kb/actions/record-unanswered-question.action";
import {
  buildDiscussionEmergencyReply,
  recordUnansweredQuestionSafely,
  resolveDiscussionRound2FallbackReply,
} from "./discussion-fallback.helper";
import {
  flushCollectedAiUsage,
  type QueuedAiUsage,
} from "../../billing/actions/usage-collector.helper";

const orchestratorLogger = createModuleLogger("discussion-orchestrator");

export interface DiscussionInput {
  userMessage: string;
  persona: "assistant" | "admin";
  owner: {
    owner_id: string;
    business_name: string;
    business_type: string;
    owner_name?: string | null;
    owner_timezone?: string | null;
  };
  chatContext: {
    botName: string;
    knowledgeBaseContext: string;
    customPersonaPrompt: string;
    responseLanguage?: string;
    ownerSalutation?: string;
    defaultReminderLabel?: string;
    injectedFinanceSkills?: string;
    financeTools?: any[];
    hasKbMedia?: boolean; multiBubbleReplyEnabled?: boolean; scopeMode?: "business_only" | "flexible_general";
  };
  memory: {
    memoryDigest?: string;
    recentTurns: any[];
  };
  effectiveModel: string;
  requestId?: string;
  channel?: string;
  isGroup?: boolean;
  preset?: {
    model_id: string;
    tier_required?: "free" | "pro";
    strip_thinking_tags?: boolean;
    temperature: number;
    max_tokens: number;
    timeout_ms?: number;
    provider_config?: import("../../../adapters/ai/types").AiProviderRuntimeConfig;
    confidence_threshold: number;
    supports_vision: boolean; supports_audio: boolean; supports_web_search: boolean;
    fallback_model_id: string | null; extra_params?: Record<string, any>;
  };
  attachments?: any[];
}

export interface DiscussionResult {
  reply: string;
  aiResult: ExtractedChatResponse;
  audit: GuardrailValidationResult;
  roundsCount: number;
}

/**
 * DiscussionOrchestrator:
 * Mengoordinasikan Metode AI Diskusi (Multi-Agent Critique & Refine Loop)
 * antara Generator AI dan Critic/Auditor AI sebelum balasan dikirimkan.
 */
export class DiscussionOrchestrator {
  static async executeDiscussionLoop(input: DiscussionInput): Promise<DiscussionResult> {
    const startTime = Date.now();
    const turnReqId = input.requestId || `chat-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const queuedUsage: QueuedAiUsage[] = [];
    const flush = () =>
      flushCollectedAiUsage(input.owner.owner_id, turnReqId, queuedUsage).catch(() => {});
    const isCustomer = input.persona === "admin";
    const hasPhotoAttachment = Boolean(
      input.attachments?.some(
        (a) => a.file_type === "photo" || a.mime_type?.startsWith("image/")
      )
    );

    const assistantWebSearchEnabled =
      input.persona === "assistant" && Boolean(input.preset?.supports_web_search);

    const runtimeOptions = {
      temperature: input.preset?.temperature, maxTokens: input.preset?.max_tokens,
      timeoutMs: input.preset?.timeout_ms, providerConfig: input.preset?.provider_config,
      tierRequired: input.preset?.tier_required, stripThinkingTags: input.preset?.strip_thinking_tags,
      supportsWebSearch: assistantWebSearchEnabled, extraParams: input.preset?.extra_params,
      fallbackModelId: input.preset?.fallback_model_id,
      tools: input.persona === "assistant" ? input.chatContext.financeTools : undefined,
      attachments: input.attachments,
    };

    // 1. Putaran 1: Generator AI menghasilkan Draf Awal
    let aiResult = await aiAdapter.extractChatResponse(
      input.userMessage,
      input.persona,
      {
        businessName: input.owner.business_name,
        businessType: input.owner.business_type,
        ownerName: input.owner.owner_name || undefined,
        ownerSalutation: input.chatContext.ownerSalutation,
        defaultReminderLabel: input.chatContext.defaultReminderLabel,
        botName: input.chatContext.botName,
        knowledgeBaseContext: input.chatContext.knowledgeBaseContext,
        memoryDigest: input.memory.memoryDigest,
        customPersonaPrompt: input.chatContext.customPersonaPrompt,
        responseLanguage: input.chatContext.responseLanguage,
        timezone: input.owner.owner_timezone || undefined,
        isGroup: input.isGroup,
        injectedFinanceSkills:
          input.persona === "assistant" ? input.chatContext.injectedFinanceSkills : undefined,
        hasKbMedia: input.chatContext.hasKbMedia, multiBubbleReplyEnabled: input.chatContext.multiBubbleReplyEnabled,
        recentTurns: input.memory.recentTurns,
      },
      input.effectiveModel,
      runtimeOptions
    );
    queuedUsage.push({
      suffix: "gen-r1",
      model: aiResult.model_used || input.effectiveModel,
      feature: input.attachments?.some((a) => a.file_type === "photo" || a.mime_type?.startsWith("image/")) ? "ocr" : "chat",
      usage: aiResult.usage,
      latencyMs: aiResult.latency_ms,
    });

    let draftReply = AiCotCleaner.cleanThinkingArtifacts(aiResult.reply);

    if (aiResult.is_empty_provider_response) {
      await flush();
      return {
        reply: draftReply,
        aiResult,
        audit: {
          isValid: true,
          confidenceScore: 1,
          violationType: null,
          actionDirective: "apologize",
          critique: "Respons provider kosong / terblokir filter internal penyedia; lewati audit sekunder.",
          reason: "empty_provider_response",
          correctedReply: null,
          judgeModel: "deterministic-empty-guard",
        },
        roundsCount: 1,
      };
    }

    if (input.persona === "assistant" && aiResult.finance_mcp) {
      await flush();
      return {
        reply: draftReply,
        aiResult,
        audit: {
          isValid: true,
          confidenceScore: 1,
          violationType: null,
          actionDirective: "approve",
          critique: "MCP tool invocation akan dieksekusi oleh validator & eksekutor deterministik backend.",
          reason: "finance_mcp_tool_call",
          correctedReply: null,
          judgeModel: "deterministic-mcp",
        },
        roundsCount: 1,
      };
    }

    // 2. Sesi Evaluasi: Critic / Auditor AI menginspeksi Draf Awal
    let audit = await guardrailService.validateDraftReply({
      userMessage: input.userMessage,
      draftReply,
      persona: input.persona,
      botName: input.chatContext.botName,
      knowledgeBaseContext: input.chatContext.knowledgeBaseContext,
      businessName: input.owner.business_name,
      responseLanguage: input.chatContext.responseLanguage,
      hasPhotoAttachment,
      customPersonaPrompt: input.chatContext.customPersonaPrompt,
      supportsWebSearch: assistantWebSearchEnabled, kbMediaIds: aiResult.kb_media_ids, recentTurns: input.memory.recentTurns, scopeMode: input.chatContext.scopeMode,
    });
    if (audit.usage) {
      queuedUsage.push({
        suffix: "guard-r1",
        model: audit.judgeModel,
        feature: "guardrail",
        usage: audit.usage,
        isGuardrail: true,
        latencyMs: audit.latencyMs,
      });
    }

    // 3. Jika Auditor Menyetujui (Valid) -> Selesai dalam 1 Putaran
    if (audit.isValid) {
      orchestratorLogger.info("Metode AI Diskusi: Draf 1 lolos audit", {
        persona: input.persona,
        latencyMs: Date.now() - startTime,
      });
      await flush();
      return {
        reply: draftReply,
        aiResult,
        audit,
        roundsCount: 1,
      };
    }

    // 4. Jika Penolakan Kerahasiaan untuk Pelanggan (Customer Data Leakage)
    // Langsung gunakan pesan penolakan santun tanpa perlu putaran diskusi ulang
    if (isCustomer && audit.actionDirective === "refuse_politely" && audit.correctedReply) {
      orchestratorLogger.info("Metode AI Diskusi: Perlindungan rahasia data pelanggan dieksekusi", {
        critique: audit.critique,
      });

      // PEREKAMAN FASE 2: Penolakan Instan Keamanan / Kebocoran / Out-of-Scope
      const reason: RejectionReason =
        audit.violationType === "leakage"
          ? "leakage"
          : audit.violationType === "inappropriate"
          ? "out_of_scope"
          : "jailbreak";

      await recordUnansweredQuestionSafely(input.owner.owner_id, input.userMessage, {
        channel: input.channel,
        reason,
      });

      await flush();
      return {
        reply: audit.correctedReply,
        aiResult: { ...aiResult, kb_media_ids: undefined, reply_bubbles: undefined },
        audit,
        roundsCount: 1,
      };
    }

    // 4b. Jika Terjadi Kerusakan Format / Kebocoran CoT dan Auditor sudah memiliki perbaikan bersih
    if (audit.actionDirective === "sanitize_clean" && audit.correctedReply && !AiCotCleaner.isEnglishMonologue(audit.correctedReply)) {
      orchestratorLogger.info("Metode AI Diskusi: Sanitasi CoT/format berhasil dieksekusi", {
        critique: audit.critique,
      });
      await flush();
      return {
        reply: audit.correctedReply,
        aiResult: { ...aiResult, kb_media_ids: undefined, reply_bubbles: undefined },
        audit,
        roundsCount: 1,
      };
    }

    // 5. Putaran 2: Dialog Diskusi & Regenerasi Terarah (Critique & Refine)
    orchestratorLogger.warn(
      `[AI-DISKUSI] Draf 1 ditolak (${audit.violationType}). Memulai putaran diskusi koreksi: ${audit.critique}`,
      {
        ownerId: input.owner.owner_id,
        violationType: audit.violationType,
        critique: audit.critique,
      }
    );

    const langInstruction = input.chatContext.responseLanguage && input.chatContext.responseLanguage !== "auto"
      ? `dalam format/bahasa: ${input.chatContext.responseLanguage}`
      : "sesuai bahasa/dialek penanya";

    const isFreeTier = input.effectiveModel.includes("free") || input.effectiveModel.includes("nemotron");
    const critiquePrompt = isFreeTier
      ? `${input.userMessage}\n\n(Catatan: Berikan jawaban langsung ${langInstruction} yang santun, tanpa proses berpikir)`
      : `${input.userMessage}\n\n[Instruksi Revisi: Jawab langsung permintaan pengguna di atas secara ramah, lengkap, dan rapi ${langInstruction}. Catatan perbaikan: ${audit.critique}. DILARANG menyertakan proses berpikir internal atau mengulang teks instruksi ini.]`;

    try {
      const refinedResult = await aiAdapter.extractChatResponse(
        critiquePrompt,
        input.persona,
        {
          businessName: input.owner.business_name,
          businessType: input.owner.business_type,
          ownerName: input.owner.owner_name || undefined,
          ownerSalutation: input.chatContext.ownerSalutation,
          defaultReminderLabel: input.chatContext.defaultReminderLabel,
          botName: input.chatContext.botName,
          knowledgeBaseContext: input.chatContext.knowledgeBaseContext,
          customPersonaPrompt: input.chatContext.customPersonaPrompt,
          responseLanguage: input.chatContext.responseLanguage,
          timezone: input.owner.owner_timezone || undefined,
          isGroup: input.isGroup,
          hasKbMedia: input.chatContext.hasKbMedia, multiBubbleReplyEnabled: input.chatContext.multiBubbleReplyEnabled,
          recentTurns: input.memory.recentTurns,
        },
        input.effectiveModel,
        runtimeOptions
      );
      queuedUsage.push({
        suffix: "gen-r2",
        model: refinedResult.model_used || input.effectiveModel,
        feature: "chat",
        usage: refinedResult.usage,
        latencyMs: refinedResult.latency_ms,
      });

      if (
        (!refinedResult.kb_media_ids || refinedResult.kb_media_ids.length === 0) &&
        Array.isArray(aiResult.kb_media_ids) &&
        aiResult.kb_media_ids.length > 0
      ) {
        refinedResult.kb_media_ids = aiResult.kb_media_ids;
      }

      let finalReply = AiCotCleaner.cleanThinkingArtifacts(refinedResult.reply);

      // LANGKAH 4: Auditor AI Memvalidasi Ulang Draf 2 (Audit Putaran 2)
      const auditRound2 = await guardrailService.validateDraftReply({
        userMessage: input.userMessage,
        draftReply: finalReply,
        persona: input.persona,
        botName: input.chatContext.botName,
        knowledgeBaseContext: input.chatContext.knowledgeBaseContext,
        businessName: input.owner.business_name,
        responseLanguage: input.chatContext.responseLanguage,
        hasPhotoAttachment,
        customPersonaPrompt: input.chatContext.customPersonaPrompt,
        supportsWebSearch: assistantWebSearchEnabled, kbMediaIds: refinedResult.kb_media_ids, recentTurns: input.memory.recentTurns, scopeMode: input.chatContext.scopeMode,
      });
      if (auditRound2.usage) {
        queuedUsage.push({
          suffix: "guard-r2",
          model: auditRound2.judgeModel,
          feature: "guardrail",
          usage: auditRound2.usage,
          isGuardrail: true,
          latencyMs: auditRound2.latencyMs,
        });
      }
      await flush();

      // 4A. Jika Draf 2 Lolos Audit -> Kirim Draf 2
      if (auditRound2.isValid && !AiCotCleaner.isEnglishMonologue(finalReply)) {
        orchestratorLogger.info("Metode AI Diskusi: Draf 2 sukses lolos validasi ulang (Langkah 4)", {
          roundsCount: 2,
          totalLatencyMs: Date.now() - startTime,
        });
        return {
          reply: finalReply,
          aiResult: refinedResult,
          audit: auditRound2,
          roundsCount: 2,
        };
      }

      // 4B. Jika Draf 2 MASIH GAGAL -> Jalankan Graceful Rejection Fallback
      orchestratorLogger.warn(
        `[AI-DISKUSI] Draf 2 tetap tidak valid (${auditRound2.violationType}). Mengaktifkan Graceful Fallback.`,
        {
          ownerId: input.owner.owner_id,
          violationType: auditRound2.violationType,
          critique: auditRound2.critique,
        }
      );

      const fallbackReply = await resolveDiscussionRound2FallbackReply({
        ownerId: input.owner.owner_id,
        ownerName: input.owner.owner_name,
        customPersonaPrompt: input.chatContext.customPersonaPrompt,
        ownerSalutation: input.chatContext.ownerSalutation,
        userMessage: input.userMessage,
        channel: input.channel,
        isCustomer,
        auditRound2,
      });

      return {
        reply: fallbackReply,
        aiResult: { ...refinedResult, kb_media_ids: undefined, reply_bubbles: undefined },
        audit: auditRound2,
        roundsCount: 2,
      };
    } catch (refineErr: any) {
      await flush();
      orchestratorLogger.error(`Gagal pada putaran diskusi AI: ${refineErr.message}`, refineErr);
      const safeEmergencyReply = buildDiscussionEmergencyReply({
        isCustomer,
        ownerSalutation: input.chatContext.ownerSalutation,
        customPersonaPrompt: input.chatContext.customPersonaPrompt,
        ownerName: input.owner.owner_name,
      });
      return {
        reply: safeEmergencyReply,
        aiResult: { ...aiResult, kb_media_ids: undefined, reply_bubbles: undefined },
        audit,
        roundsCount: 1,
      };
    }
  }
}
