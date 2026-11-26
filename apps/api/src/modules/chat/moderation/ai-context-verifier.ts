import { aiAdapter } from "../../../adapters/ai";
import { modelProfilesRegistry } from "../../../adapters/ai/eval/model-profiles.registry";
import { PromptEngine } from "../../../adapters/ai/prompts/prompt-engine";
import type { AiChatOptions, AiChatResult } from "../../../adapters/ai/types";
import { createModuleLogger } from "../../../logs";
import type { ModerationCategory } from "./moderation.types";

const verifierLogger = createModuleLogger("moderation-ai-verifier");

export type ModerationAiCaller = (
  options: AiChatOptions,
  preferredFallbackModels?: string[]
) => Promise<AiChatResult>;

export interface AiModerationVerifyInput {
  text: string;
  matchedWord: string;
  category: ModerationCategory;
  senderName?: string;
  quotedText?: string;
  businessName?: string;
  businessType?: string;
  customModerationInstructions?: string | null;
  customBannedWords?: string[];
  model?: string;
  isGroup?: boolean;
  aiCaller?: ModerationAiCaller;
}

export interface AiModerationVerifyResult {
  isViolation: boolean;
  reason: string;
  fallbackApplied: boolean;
}

function buildCustomPolicyText(input: AiModerationVerifyInput): string {
  const parts: string[] = [];
  if (input.customModerationInstructions?.trim()) {
    parts.push(`Instruksi Khusus Owner: ${input.customModerationInstructions.trim()}`);
  }
  if (input.customBannedWords && input.customBannedWords.length > 0) {
    parts.push(`Kata/Topik Sensitif Tambahan Owner: ${input.customBannedWords.join(", ")}`);
  }
  if (parts.length === 0) {
    return "Ikuti etika komunikasi bisnis dan komunitas Indonesia yang wajar serta sopan.";
  }
  return parts.join("\n");
}

function escapeAuditFence(raw: string): string {
  return raw.replace(/<\/?message_to_audit>/gi, "[tag]");
}

/**
 * Verifikator Konteks AI (Tahap 2):
 * Memastikan kata bermakna ganda (misal 'anjing', 'babi') tidak menimbulkan false positive
 * pada percakapan wajar seperti mencari hewan peliharaan atau diskusi produk.
 */
export class AiContextVerifier {
  static async verify(input: AiModerationVerifyInput): Promise<AiModerationVerifyResult> {
    const systemPrompt = PromptEngine.loadTemplate("moderation-verifier.system.md", {
      businessName: input.businessName?.trim() || "Usaha / Komunitas",
      businessType: input.businessType?.trim() || "Umum",
      customModerationPolicy: buildCustomPolicyText(input),
    });

    const quotedBlock = input.quotedText?.trim()
      ? `Pesan yang Dibalas: "${escapeAuditFence(input.quotedText.trim())}"\n`
      : "";

    const userPrompt =
      `Saluran: ${input.isGroup ? "Grup" : "Chat Personal"}\n` +
      `Pengirim: ${input.senderName || "Pengguna"}\n` +
      `Kata Pemicu: "${input.matchedWord}" (Kategori: ${input.category})\n` +
      quotedBlock +
      `Audit isi pesan berikut:\n<message_to_audit>\n${escapeAuditFence(input.text)}\n</message_to_audit>`;

    const callAi = input.aiCaller ?? aiAdapter.chatWithFallback.bind(aiAdapter);
    const effectiveModel = input.model || "nvidia/nemotron-3.5-lightning-free";
    const profile = modelProfilesRegistry.getProfile(effectiveModel);
    const effectiveMaxTokens = Math.min(Math.max(profile.maxTokens || 1500, 4096), 8192);

    try {
      const response = await callAi(
        {
          model: input.model,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
          temperature: 0.0,
          max_tokens: effectiveMaxTokens,
          timeout_ms: 15000,
          response_format: { type: "json_object" },
        },
        ["nvidia/nemotron-3.5-lightning-free"]
      );

      const cleaned = response.content
        .replace(/<think>[\s\S]*?<\/think>/gi, "")
        .replace(/```(?:json)?\s*/gi, "")
        .replace(/```/g, "")
        .trim();

      const parsed =
        aiAdapter.parseFirstValidJsonObject(cleaned) ||
        aiAdapter.parseFirstValidJsonObject(response.content);

      if (parsed && typeof parsed.is_violation === "boolean") {
        const reason = String(parsed.reason || "Dievaluasi oleh AI Context Verifier.");
        verifierLogger.info(
          `AI Context Verifier: '${input.matchedWord}' -> ${parsed.is_violation ? "PELANGGARAN" : "AMAN"} (${reason})`,
          { matchedWord: input.matchedWord, category: input.category }
        );
        return {
          isViolation: parsed.is_violation,
          reason,
          fallbackApplied: false,
        };
      }

      verifierLogger.warn(
        "Respon AI Context Verifier tidak valid JSON, menerapkan fail-open untuk kata ambigu",
        { matchedWord: input.matchedWord, rawPreview: cleaned.slice(0, 120) }
      );
      return {
        isViolation: false,
        reason: "Fail-open: output verifikator AI tidak valid.",
        fallbackApplied: true,
      };
    } catch (err: any) {
      verifierLogger.warn(
        "Gagal menghubungi AI Context Verifier, menerapkan fail-open untuk kata ambigu",
        { matchedWord: input.matchedWord, err: err instanceof Error ? err.message : String(err) }
      );
      return {
        isViolation: false,
        reason: "Fail-open: layanan verifikator AI tidak tersedia/timeout.",
        fallbackApplied: true,
      };
    }
  }
}
