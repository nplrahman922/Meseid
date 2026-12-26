import { env } from '../../../config/env';
import { createModuleLogger } from '../../../logs';
import { redactSecrets } from '../../../lib/security-sanitize';
import { AiCotCleaner } from '../sanitizer/ai-cot-cleaner';
import { resolveDbProviderForModel } from './db-provider-resolver';
import type { AiChatOptions, AiChatResult, AiUsageStats } from '../types';

const aiLogger = createModuleLogger('ai-gateway-client');

/**
 * Client untuk memanggil HTTP endpoint /chat/completions dari provider AI aktif di PostgreSQL.
 */
export async function executeChatCompletion(
  options: AiChatOptions,
  config?: { baseUrl?: string; apiKey?: string; defaultModel?: string; extraHeaders?: Record<string, string> }
): Promise<AiChatResult> {
  const model = options.model || config?.defaultModel || env.AI_DEFAULT_MODEL_FREE;
  let providerCfg = options.providerConfig;

  // Jika pemanggil internal (Guardrail, Memory Distiller, Moderation, dll.) tidak mengirim providerConfig,
  // resolusikan provider aktif & API key terenkripsi langsung dari tabel PostgreSQL ai_providers.
  if (!providerCfg && !config?.apiKey) {
    const dbProvider = await resolveDbProviderForModel(model);
    if (dbProvider) {
      providerCfg = dbProvider;
    }
  }

  const rawBaseUrl = providerCfg?.baseUrl || config?.baseUrl || env.AI_GATEWAY_URL;
  const baseUrl = rawBaseUrl.replace(/\/+$/, '');
  const isCustomLocal = providerCfg?.driverType === 'openai_compatible' && providerCfg?.apiKey === null;
  const apiKey =
    providerCfg?.apiKey !== undefined && providerCfg?.apiKey !== null && providerCfg.apiKey !== ''
      ? providerCfg.apiKey
      : isCustomLocal
      ? ''
      : config?.apiKey || '';
  const url = `${baseUrl}/chat/completions`;

  if (!apiKey && !isCustomLocal) {
    throw new Error(
      'API key provider AI belum dikonfigurasi di database (tabel ai_providers). Silakan tambahkan atau aktifkan provider AI melalui Panel Admin.'
    );
  }

  const payload: Record<string, any> = {
    model,
    messages: options.messages,
    temperature: options.temperature ?? 0.7,
  };

  if (typeof options.top_p === 'number') {
    payload.top_p = options.top_p;
  }

  if (options.max_tokens) {
    payload.max_tokens = options.max_tokens;
  }

  if (options.response_format) {
    payload.response_format = options.response_format;
  }

  if (Array.isArray(options.tools) && options.tools.length > 0) {
    payload.tools = options.tools;
  }

  const timeoutMs = options.timeout_ms || 8000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(config?.extraHeaders || {}),
    ...(providerCfg?.extraHeaders || {}),
  };
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    clearTimeout(timer);

    if (!response.ok) {
      const errorText = redactSecrets(await response.text().catch(() => ''));
      throw new Error(
        `Gagal chat completion dengan model '${model}' (HTTP ${response.status}): ${errorText}`
      );
    }

    const data = (await response.json()) as any;
    const rl: Record<string, string> = {};
    const h = (name: string) => response.headers.get(name) || undefined;
    if (h('x-ratelimit-limit-requests')) rl.limitRequests = h('x-ratelimit-limit-requests')!;
    if (h('x-ratelimit-remaining-requests')) rl.remainingRequests = h('x-ratelimit-remaining-requests')!;
    if (h('x-ratelimit-reset-requests')) rl.resetRequests = h('x-ratelimit-reset-requests')!;
    if (h('x-ratelimit-limit-tokens')) rl.limitTokens = h('x-ratelimit-limit-tokens')!;
    if (h('x-ratelimit-remaining-tokens')) rl.remainingTokens = h('x-ratelimit-remaining-tokens')!;
    if (h('x-ratelimit-reset-tokens')) rl.resetTokens = h('x-ratelimit-reset-tokens')!;
    if (h('retry-after')) rl.retryAfter = h('retry-after')!;
    const rateLimits = Object.keys(rl).length > 0 ? rl : undefined;

    const choice = data.choices?.[0];
    let content = choice?.message?.content || '';
    if (!content && choice?.message?.reasoning) {
      const cleanedReasoning = AiCotCleaner.cleanThinkingArtifacts(choice.message.reasoning);
      if (!AiCotCleaner.isEnglishMonologue(cleanedReasoning)) {
        content = cleanedReasoning;
      }
    }
    const rawUsage = data.usage || {};

    const usage: AiUsageStats = {
      prompt_tokens: Number(rawUsage.prompt_tokens) || 0,
      completion_tokens: Number(rawUsage.completion_tokens) || 0,
      total_tokens: Number(rawUsage.total_tokens) || 0,
      cost: Number(rawUsage.cost) || 0,
    };

    aiLogger.info(`AI Response diterima dari model ${model}`, {
      action: 'chat_completion',
      model,
      totalTokens: usage.total_tokens,
      cost: usage.cost,
    });

    return {
      content,
      model,
      usage,
      rateLimits,
      finish_reason: choice?.finish_reason,
      tool_calls: Array.isArray(choice?.message?.tool_calls) ? choice.message.tool_calls : undefined,
      raw: data,
    };
  } catch (err: any) {
    clearTimeout(timer);
    const safeMsg = redactSecrets(err?.message || 'Unknown AI gateway error');
    aiLogger.error(`Error pada chat completion model '${model}': ${safeMsg}`, undefined, {
      model,
    });
    throw err;
  }
}
