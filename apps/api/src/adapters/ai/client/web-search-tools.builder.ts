import type { AiChatOptions, AiToolDefinition, VercelServerToolType } from '../types';

export const DEFAULT_GATEWAY_SEARCH_TOOL: VercelServerToolType = 'vercel:perplexity_search';

const ALLOWED_GATEWAY_SEARCH_TOOLS = new Set<VercelServerToolType>([
  'vercel:browserbase_fetch',
  'vercel:browserbase_search',
  'vercel:deepseek_fetch',
  'vercel:deepseek_search',
  'vercel:exa_search',
  'vercel:parallel_search',
  'vercel:perplexity_search',
  'vercel:tako_contents',
  'vercel:tako_search',
]);

/**
 * Membangun konfigurasi payload Vercel AI Gateway (`/chat/completions`) secara aman per model percobaan.
 * - Mengaktifkan server-tool pencarian web Gateway (default `vercel:perplexity_search`) untuk model Pro
 *   dengan `search_grounding: true` (seperti lini Google Gemini).
 * - Melepas tool pada model search-native (`perplexity/*`) dan model free/fallback tanpa fitur search.
 */
export class WebSearchToolsBuilder {
  static resolveServerToolType(extraParams?: Record<string, any>): VercelServerToolType {
    const candidate = extraParams?.search_tool_type;
    if (typeof candidate === 'string' && ALLOWED_GATEWAY_SEARCH_TOOLS.has(candidate as VercelServerToolType)) {
      return candidate as VercelServerToolType;
    }
    return DEFAULT_GATEWAY_SEARCH_TOOL;
  }

  static buildToolsForModel(
    modelId: string,
    webSearchConfig?: { enabled: boolean; extra_params?: Record<string, any> }
  ): AiToolDefinition[] | undefined {
    if (!webSearchConfig?.enabled) return undefined;

    const normalized = (modelId || '').toLowerCase();
    const isFreeModel = normalized.endsWith('-free') || normalized.includes('free');
    if (isFreeModel || normalized.startsWith('perplexity/')) {
      return undefined;
    }

    if (webSearchConfig.extra_params?.search_grounding === true) {
      return [{ type: this.resolveServerToolType(webSearchConfig.extra_params) }];
    }

    return undefined;
  }

  static applyForModel(modelId: string, options: AiChatOptions): AiChatOptions {
    const extraParams = options.web_search_config?.extra_params;
    const isVercelProvider =
      !options.providerConfig?.driverType ||
      options.providerConfig.driverType === 'vercel_gateway';
    const searchTools = isVercelProvider
      ? this.buildToolsForModel(modelId, options.web_search_config)
      : undefined;
    const mergedTools =
      searchTools && searchTools.length > 0
        ? [...(Array.isArray(options.tools) ? options.tools : []), ...searchTools]
        : Array.isArray(options.tools) && options.tools.length > 0
        ? options.tools
        : undefined;
    const topP =
      typeof options.top_p === 'number'
        ? options.top_p
        : typeof extraParams?.top_p === 'number'
        ? extraParams.top_p
        : undefined;

    return {
      ...options,
      model: modelId,
      top_p: topP,
      tools: mergedTools,
    };
  }
}
