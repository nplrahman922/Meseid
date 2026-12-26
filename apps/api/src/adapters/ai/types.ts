export type AiRole = 'system' | 'user' | 'assistant';

export interface AiMessage {
  role: AiRole;
  content: string | any[];
}

export interface AiModelPricing {
  input: string;
  output: string;
}

export interface AiModelInfo {
  id: string;
  name: string;
  owned_by: string;
  context_window: number;
  max_tokens: number;
  is_free: boolean;
  pricing?: AiModelPricing;
  modalities?: {
    input: string[];
    output: string[];
  };
  tags?: string[];
  description?: string;
}

export type VercelServerToolType =
  | 'vercel:browserbase_fetch'
  | 'vercel:browserbase_search'
  | 'vercel:deepseek_fetch'
  | 'vercel:deepseek_search'
  | 'vercel:exa_search'
  | 'vercel:parallel_search'
  | 'vercel:perplexity_search'
  | 'vercel:tako_contents'
  | 'vercel:tako_search';

export interface AiToolDefinition {
  type: VercelServerToolType;
}

export interface AiWebSearchConfig {
  enabled: boolean;
  extra_params?: Record<string, any>;
}

export type AiProviderDriverType =
  | 'vercel_gateway'
  | 'openrouter'
  | 'huggingface_router'
  | 'gemini_openai'
  | 'groq'
  | 'qwen_dashscope'
  | 'openai_compatible';

export interface AiProviderRuntimeConfig {
  providerCode?: string;
  driverType?: AiProviderDriverType;
  baseUrl?: string;
  apiKey?: string | null;
  extraHeaders?: Record<string, string>;
}

export interface AiChatOptions {
  model?: string;
  messages: AiMessage[];
  temperature?: number;
  top_p?: number;
  max_tokens?: number;
  timeout_ms?: number;
  response_format?: {
    type: 'json_object' | 'text';
  };
  tools?: Array<AiToolDefinition | Record<string, any>>;
  web_search_config?: AiWebSearchConfig;
  providerConfig?: AiProviderRuntimeConfig;
  disableFallback?: boolean;
  tierPolicy?: 'free_only' | 'paid_allowed';
}

export interface AiUsageStats {
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  cost: number;
}

export interface AiRateLimitInfo {
  limitRequests?: string;
  remainingRequests?: string;
  resetRequests?: string;
  limitTokens?: string;
  remainingTokens?: string;
  resetTokens?: string;
  retryAfter?: string;
}

export interface AiChatResult {
  content: string;
  model: string;
  usage: AiUsageStats;
  rateLimits?: AiRateLimitInfo;
  finish_reason?: string;
  tool_calls?: any[];
  attempts?: number;
  raw?: any;
}

export interface AiTransactionItem {
  type: 'expense' | 'income';
  amount: number;
  category: string;
  notes: string;
}

export interface AiScheduleItem {
  action: 'create' | 'delete' | 'edit_reminder' | 'confirm_pending' | 'cancel_pending' | 'inquiry' | 'none';
  title?: string;
  target_title?: string;
  start_at?: string; // ISO 8601 string dalam zona waktu owner
  end_at?: string;
  notes?: string;
  reminder_minutes?: number[] | null;
}

export interface AiExtractionResult {
  reply: string;
  reply_bubbles?: string[];
  intent: 'expense' | 'income' | 'inquiry' | 'schedule' | 'general';
  sentiment: 'positive' | 'neutral' | 'negative';
  summary: string;
  transaction: AiTransactionItem | null;
  transactions?: AiTransactionItem[];
  schedule?: AiScheduleItem | null;
  schedules?: AiScheduleItem[];
  finance_mcp?: any;
  kb_media_ids?: string[];
  model_used: string;
  attempts: number;
  latency_ms: number;
  schema_valid: boolean;
  is_empty_provider_response?: boolean;
  usage?: AiUsageStats;
}

export interface AiTestResult {
  success: boolean;
  model: string;
  prompt: string;
  reply: string;
  usage?: AiUsageStats;
  latency_ms: number;
  error?: string;
}

export interface SyncModelsOptions {
  forceRefresh?: boolean;
  maxRetries?: number;
  retryDelayMs?: number;
  probeHealth?: boolean;
}

export interface ParsedAiModelRecord {
  provider: string;
  model_id: string;
  tier: 'free' | 'pro';
  currency: string;
  enabled: boolean;
  price_input_per_1m: number;
  price_output_per_1m: number;
  name?: string;
  context_window?: number;
}

export interface SyncAiModelsResult {
  success: boolean;
  total_fetched: number;
  total_synced: number;
  total_free: number;
  total_pro: number;
  models: ParsedAiModelRecord[];
  duration_ms: number;
  error?: string;
}

export interface AiModelDbRecord {
  id: string;
  provider: string;
  model_id: string;
  tier: 'free' | 'pro';
  currency: string;
  enabled: boolean;
  price_input_per_1m: string;
  price_output_per_1m: string;
  created_at: Date;
  updated_at: Date;
}

export type ActionDirective =
  | 'approve'          // Draf aman, lolos tanpa koreksi
  | 'apologize'        // Minta maaf santun karena data belum tersedia / kendala
  | 'refuse_politely'  // Tolak sopan pembocoran rahasia dapur ke pelanggan
  | 'clarify'          // Minta klarifikasi kebutuhan pengguna
  | 'direct_guide'     // Tuntun ke paket / kebijakan resmi di KB
  | 'sanitize_clean';  // Bersihkan dari artefak format JSON mentah

export interface ConversationTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface BusinessContext {
  businessName?: string;
  businessType?: string;
  ownerName?: string;
  ownerSalutation?: string;
  defaultReminderLabel?: string;
  botName?: string;
  knowledgeBaseContext?: string;
  memoryDigest?: string;
  customPersonaPrompt?: string;
  responseLanguage?: string;
  timezone?: string;
  isGroup?: boolean;
  supportsWebSearch?: boolean;
  injectedFinanceSkills?: string;
  hasKbMedia?: boolean;
  multiBubbleReplyEnabled?: boolean;
  recentTurns?: ConversationTurn[];
}


