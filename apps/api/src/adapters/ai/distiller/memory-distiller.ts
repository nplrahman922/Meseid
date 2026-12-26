import { createModuleLogger } from '../../../logs';
import { chatWithFallback } from '../client/chat-fallback';
import { PromptEngine } from '../prompts/prompt-engine';
import type { AiProviderRuntimeConfig } from '../types';

const aiLogger = createModuleLogger('ai-memory-distiller');

export interface DistillConversationOptions {
  modelOverride?: string;
  providerConfig?: AiProviderRuntimeConfig;
  tierPolicy?: 'free_only' | 'paid_allowed';
  timeoutMs?: number;
}

/**
 * Menganalisis riwayat pesan sebelumnya untuk menghasilkan intisari konteks percakapan (Memory Digest).
 * Menggunakan model preset aktif (mis. Gemini untuk Pro) dengan timeout ketat agar tidak pernah menggantung.
 */
export async function distillConversationContext(
  history: Array<{ role: 'user' | 'assistant'; content: string }>,
  latestMessage: string = '',
  modelOrOptions?: string | DistillConversationOptions
): Promise<string | null> {
  if (!history || history.length === 0) {
    return null;
  }

  const opts: DistillConversationOptions =
    typeof modelOrOptions === 'string' ? { modelOverride: modelOrOptions } : modelOrOptions || {};

  const DISTILLER_MODEL = opts.modelOverride || 'nvidia/nemotron-3.5-lightning-free';
  const isFreeModel =
    opts.tierPolicy === 'free_only' ||
    (!opts.tierPolicy && (DISTILLER_MODEL.includes('free') || DISTILLER_MODEL.includes('nemotron')));

  const formattedHistory = history
    .map((h) => `${h.role === 'user' ? 'Pelanggan' : 'Bot'}: ${h.content}`)
    .join('\n');

  const systemPrompt = PromptEngine.loadTemplate('memory-distiller.system.md');

  const userPrompt = `--- RIWAYAT PERCAKAPAN SEBELUMNYA (${history.length} pesan) ---
${formattedHistory}
--------------------------------------------------
PESAN TERKINI PENGGUNA: "${latestMessage}"

Tuliskan ringkasan konteks memori aktif:`;

  try {
    const result = await chatWithFallback(
      {
        model: DISTILLER_MODEL,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        temperature: 0.1,
        max_tokens: 1000,
        timeout_ms: opts.timeoutMs ?? 12000,
        providerConfig: opts.providerConfig,
        disableFallback: true,
        tierPolicy: isFreeModel ? 'free_only' : 'paid_allowed',
      },
      []
    );

    const cleaned = result.content
      .replace(/<think>[\s\S]*?<\/think>/gi, '')
      .trim();

    return cleaned || null;
  } catch (err: any) {
    aiLogger.warn(`Gagal menjalankan distillConversationContext: ${err.message}. Lanjut tanpa memori digest.`);
    return null;
  }
}
