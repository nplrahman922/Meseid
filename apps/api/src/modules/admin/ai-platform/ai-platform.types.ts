import type { AiProviderDriverType } from "../../../adapters/ai/types";

export const ALLOWED_DRIVER_TYPES: readonly AiProviderDriverType[] = [
  "vercel_gateway",
  "openrouter",
  "huggingface_router",
  "gemini_openai",
  "groq",
  "qwen_dashscope",
  "openai_compatible",
] as const;

export interface AdminAiProviderItem {
  id: string;
  providerCode: string;
  displayName: string;
  driverType: AiProviderDriverType;
  baseUrl: string;
  hasApiKey: boolean;
  apiKeyHint: string | null;
  extraHeaders: Record<string, string>;
  isActive: boolean;
  presetCount: number;
  lastTestedAt: string | null;
  lastTestStatus: "healthy" | "error" | null;
  lastTestLatencyMs: number | null;
  lastTestError: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UpsertAiProviderInput {
  id?: string;
  providerCode: string;
  displayName: string;
  driverType: AiProviderDriverType;
  baseUrl: string;
  apiKey?: string | null;
  clearApiKey?: boolean;
  extraHeaders?: Record<string, string>;
  isActive?: boolean;
}

export interface DiscoveredProviderModel {
  id: string;
  name: string;
  ownedBy?: string;
  contextWindow?: number;
  maxOutputTokens?: number;
  supportsVisionHint?: boolean;
  supportsAudioHint?: boolean;
  supportsReasoningHint?: boolean;
  isFreeHint?: boolean;
  priceInputPer1mHint?: number;
  priceOutputPer1mHint?: number;
}

export interface AdminAiPresetItem {
  id: string;
  presetCode: string;
  displayName: string;
  badge: string;
  description: string;
  tierRequired: "free" | "pro";
  providerId: string | null;
  providerCode: string | null;
  providerDisplayName: string;
  providerDriverType: AiProviderDriverType;
  providerIsActive: boolean;
  modelId: string;
  fallbackModelId: string | null;
  allowedPersonas: "both" | "assistant" | "admin";
  temperature: number;
  maxTokens: number;
  maxInputTokens: number;
  timeoutMs: number;
  confidenceThreshold: number;
  systemPromptStyle: "strict_json" | "plain_text_regex" | "few_shot_markdown";
  stripThinkingTags: boolean;
  supportsVision: boolean;
  supportsAudio: boolean;
  supportsWebSearch: boolean;
  supportsReasoning: boolean;
  modalityType: "LLM" | "VLM" | "LMM";
  score: number;
  priorityOrder: number;
  isActive: boolean;
  extraParams: Record<string, any>;
  priceInputPer1m: number;
  priceOutputPer1m: number;
  activeOwnerCount: number;
  updatedAt: string;
}

export interface UpsertAdminPresetInput {
  id?: string;
  presetCode: string;
  displayName: string;
  badge: string;
  description: string;
  tierRequired: "free" | "pro";
  providerId?: string | null;
  modelId: string;
  fallbackModelId?: string | null;
  allowedPersonas?: "both" | "assistant" | "admin";
  temperature?: number;
  maxTokens?: number;
  maxInputTokens?: number;
  timeoutMs?: number;
  confidenceThreshold?: number;
  systemPromptStyle?: "strict_json" | "plain_text_regex" | "few_shot_markdown";
  stripThinkingTags?: boolean;
  supportsVision?: boolean;
  supportsAudio?: boolean;
  supportsWebSearch?: boolean;
  supportsReasoning?: boolean;
  score?: number;
  priorityOrder?: number;
  isActive?: boolean;
  extraParams?: Record<string, any>;
  priceInputPer1m?: number;
  priceOutputPer1m?: number;
}

export function maskApiKeyHint(rawKey: string): string {
  const trimmed = rawKey.trim();
  if (!trimmed) return "";
  if (trimmed.length <= 8) {
    return `${trimmed.slice(0, 2)}••••${trimmed.slice(-2)}`;
  }
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

export function sanitizeProviderCode(code: string): string {
  return code
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}
