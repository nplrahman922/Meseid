import { createModuleLogger } from '../../../logs';
import { chatWithFallback } from '../client/chat-fallback';
import { JsonParser } from '../parser/json-parser';
import { PersonaPromptBuilder } from '../prompt/persona-prompt.builder';
import { ChatStylerFormatter } from '../formatter/chat-styler.formatter';
import { modelProfilesRegistry } from '../eval/model-profiles.registry';
import { extractKbMediaIdsFromOutput, stripLeakedKbMediaMarkers } from './kb-media-id.extractor';
import { normalizeExtractedReplyBubbles } from './reply-bubbles.normalizer';
import type { AiExtractionResult, AiTransactionItem, AiScheduleItem, BusinessContext } from '../types';

const aiLogger = createModuleLogger('ai-chat-extractor');

/**
 * Mengirim pesan user ke model AI dan mengekstrak balasan ramah, intent, sentimen, ringkasan,
 * serta transaksi keuangan dalam satu pemanggilan terstruktur (Single Turn JSON).
 */
export async function extractChatResponse(
  userText: string,
  persona: 'assistant' | 'admin',
  businessContext?: BusinessContext,
  model?: string,
  runtimeOptions?: {
    temperature?: number;
    maxTokens?: number;
    timeoutMs?: number;
    tierRequired?: 'free' | 'pro';
    stripThinkingTags?: boolean;
    supportsWebSearch?: boolean;
    extraParams?: Record<string, any>;
    fallbackModelId?: string | null;
    providerConfig?: import('../types').AiProviderRuntimeConfig;
    tools?: any[];
    attachments?: Array<{
      file_type: string;
      mime_type?: string;
      data_base64?: string;
    }>;
  }
): Promise<AiExtractionResult> {
  const startTime = Date.now();
  const profile = modelProfilesRegistry.getProfile(model || 'google/gemini-2.5-flash');
  const promptContext: BusinessContext | undefined =
    runtimeOptions?.supportsWebSearch !== undefined
      ? { ...businessContext, supportsWebSearch: runtimeOptions.supportsWebSearch }
      : businessContext;
  const systemPrompt = PersonaPromptBuilder.buildSystemPrompt(persona, promptContext, profile);

  try {
    const conversationMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: string | any[] }> = [
      { role: 'system', content: systemPrompt },
    ];

    if (businessContext?.recentTurns && Array.isArray(businessContext.recentTurns) && businessContext.recentTurns.length > 0) {
      for (const turn of businessContext.recentTurns) {
        if (turn && turn.content && typeof turn.content === 'string' && turn.content.trim()) {
          conversationMessages.push({
            role: turn.role === 'assistant' ? 'assistant' : 'user',
            content: turn.content.trim(),
          });
        }
      }
    }

    // Multimodal Vision support: jika ada lampiran foto base64
    const photoAttachments = runtimeOptions?.attachments?.filter(
      (a) => a.data_base64 && (a.file_type === 'photo' || a.mime_type?.startsWith('image/'))
    );

    if (photoAttachments && photoAttachments.length > 0) {
      const parts: any[] = [{ type: 'text', text: userText || 'Tolong baca dan periksa gambar/nota ini.' }];
      for (const att of photoAttachments) {
        const mime = att.mime_type || 'image/jpeg';
        parts.push({
          type: 'image_url',
          image_url: {
            url: `data:${mime};base64,${att.data_base64}`,
          },
        });
      }
      conversationMessages.push({ role: 'user', content: parts });
    } else {
      conversationMessages.push({ role: 'user', content: userText });
    }

    const effectiveTier = runtimeOptions?.tierRequired ?? profile.tier;
    const effectiveStripThinking = runtimeOptions?.stripThinkingTags ?? profile.stripThinkingTags;
    const effectiveTemperature = runtimeOptions?.temperature ?? profile.temperature;
    const rawMaxTokens = runtimeOptions?.maxTokens ?? profile.maxTokens;
    // Hard ceiling max_tokens untuk model Pro guna mencegah overrun saldo tipis (Celah #4)
    const effectiveMaxTokens = effectiveTier === 'pro' ? Math.min(rawMaxTokens, 4000) : rawMaxTokens;

    const hasPhoto = Boolean(photoAttachments && photoAttachments.length > 0);
    const hasFinanceTools = Boolean(Array.isArray(runtimeOptions?.tools) && runtimeOptions.tools.length > 0);
    const webSearchEnabled = Boolean(runtimeOptions?.supportsWebSearch && !hasPhoto && !hasFinanceTools);
    const timeoutMs =
      typeof runtimeOptions?.timeoutMs === 'number' && runtimeOptions.timeoutMs >= 5000
        ? runtimeOptions.timeoutMs
        : effectiveTier === 'free' || effectiveStripThinking
        ? 60000
        : 35000;
    const responseFormat =
      profile.supportsJsonMode && !hasPhoto && !webSearchEnabled && !hasFinanceTools
        ? ({ type: 'json_object' } as const)
        : undefined;

    // Wajib eksekusi model yang dipilih saja (tanpa fallback lintas model)
    const chatRes = await chatWithFallback(
      {
        model: profile.modelId,
        messages: conversationMessages as any,
        temperature: effectiveTemperature,
        max_tokens: effectiveMaxTokens,
        timeout_ms: timeoutMs,
        response_format: responseFormat,
        providerConfig: runtimeOptions?.providerConfig,
        disableFallback: true,
        tierPolicy: effectiveTier === 'free' ? 'free_only' : 'paid_allowed',
        ...(hasFinanceTools ? { tools: runtimeOptions!.tools } : {}),
        web_search_config: webSearchEnabled
          ? {
              enabled: true,
              extra_params: runtimeOptions?.extraParams,
            }
          : undefined,
      },
      []
    );

    const latencyMs = Date.now() - startTime;
    const rawContent = chatRes.content.trim();
    const responseProfile =
      chatRes.model && chatRes.model !== profile.modelId
        ? modelProfilesRegistry.getProfile(chatRes.model)
        : profile;
    const nativeToolCalls =
      Array.isArray(chatRes.tool_calls) && chatRes.tool_calls.length > 0 ? chatRes.tool_calls : null;

    // Mode plain_text_regex (misal Perplexity Sonar): hanya lewati JSON/MCP parsing
    // jika model respons aktual memang plain_text_regex dan tidak mengembalikan native tool_calls
    if (responseProfile.promptStyle === 'plain_text_regex' && !nativeToolCalls) {
      const sanitizedReply = JsonParser.sanitizeRawAiReply(rawContent);
      return {
        reply: ChatStylerFormatter.format(sanitizedReply),
        intent: 'general',
        sentiment: 'neutral',
        summary: 'Percakapan pengguna',
        transaction: null,
        transactions: [],
        schedule: null,
        model_used: chatRes.model,
        attempts: chatRes.attempts || 1,
        latency_ms: latencyMs,
        schema_valid: true,
        usage: chatRes.usage,
      };
    }

    let cleaned = rawContent.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
    if (cleaned.includes('```')) {
      cleaned = cleaned.replace(/```(?:json)?\s*/gi, '').replace(/```/g, '').trim();
    }

    let parsed = JsonParser.parseFirstValidJsonObject(cleaned) || JsonParser.parseFirstValidJsonObject(rawContent);

    const hasValidReply =
      parsed &&
      typeof parsed === 'object' &&
      typeof parsed.reply === 'string' &&
      parsed.reply.trim().length > 3 &&
      parsed.reply.trim() !== '...' &&
      !parsed.reply.includes('Tulis balasan langsung');

    if (!hasValidReply && !nativeToolCalls) {
      if (profile.promptStyle !== 'plain_text_regex') {
        aiLogger.warn(`Gagal validasi skema JSON AI, fallback ke ekstraksi teks bersih`, {
          rawContent: rawContent.slice(0, 200),
        });
      }
      if (!rawContent) {
        return {
          reply:
            'Maaf, sistem AI tidak dapat memproses atau menanggapi permintaan tersebut. Silakan sampaikan keperluan bisnis atau pertanyaan resmi Anda ya.',
          intent: 'general',
          sentiment: 'neutral',
          summary: 'Respons AI kosong / ditolak filter penyedia',
          transaction: null,
          transactions: [],
          schedule: null,
          model_used: chatRes.model,
          attempts: chatRes.attempts || 1,
          latency_ms: latencyMs,
          schema_valid: false,
          is_empty_provider_response: true,
          usage: chatRes.usage,
        };
      }
      const sanitizedFallback = stripLeakedKbMediaMarkers(JsonParser.sanitizeRawAiReply(rawContent));
      const fallbackKbMediaIds = extractKbMediaIdsFromOutput(parsed, rawContent);
      return {
        reply: ChatStylerFormatter.format(sanitizedFallback),
        intent: 'general',
        sentiment: 'neutral',
        summary: 'Percakapan pengguna',
        transaction: null,
        transactions: [],
        schedule: null,
        ...(fallbackKbMediaIds.length > 0 ? { kb_media_ids: fallbackKbMediaIds } : {}),
        model_used: chatRes.model,
        attempts: chatRes.attempts || 1,
        latency_ms: latencyMs,
        schema_valid: profile.promptStyle === 'plain_text_regex',
        usage: chatRes.usage,
      };
    }

    const isAssistantPersona = persona === 'assistant';
    let transactionItems: AiTransactionItem[] = [];
    if (isAssistantPersona && Array.isArray(parsed?.transactions)) {
      for (const item of parsed.transactions) {
        if (
          item &&
          typeof item === 'object' &&
          ['expense', 'income'].includes(item.type) &&
          typeof item.amount === 'number' &&
          item.amount > 0
        ) {
          transactionItems.push({
            type: item.type,
            amount: Math.round(item.amount),
            category: String(item.category || 'Lain-lain'),
            notes: String(item.notes || userText),
          });
        }
      }
    }

    let singleTransaction: AiTransactionItem | null = null;
    if (
      isAssistantPersona &&
      parsed?.transaction &&
      typeof parsed.transaction === 'object' &&
      ['expense', 'income'].includes(parsed.transaction.type) &&
      typeof parsed.transaction.amount === 'number' &&
      parsed.transaction.amount > 0
    ) {
      singleTransaction = {
        type: parsed.transaction.type,
        amount: Math.round(parsed.transaction.amount),
        category: String(parsed.transaction.category || 'Lain-lain'),
        notes: String(parsed.transaction.notes || userText),
      };
    }

    if (transactionItems.length === 0 && singleTransaction) {
      transactionItems.push(singleTransaction);
    } else if (transactionItems.length > 0 && !singleTransaction) {
      singleTransaction = transactionItems[0];
    }

    let scheduleItem: AiScheduleItem | null = null;
    const scheduleItems: AiScheduleItem[] = [];
    const allowedScheduleActions = isAssistantPersona
      ? ['create', 'delete', 'edit_reminder', 'confirm_pending', 'cancel_pending', 'none']
      : ['create', 'none'];

    const parseScheduleArrayEntry = (rawObj: any): AiScheduleItem | null => {
      if (!rawObj || typeof rawObj !== 'object') return null;
      const actionVal = rawObj.action ? String(rawObj.action) : 'create';
      const remMins = Array.isArray(rawObj.reminder_minutes)
        ? rawObj.reminder_minutes
            .map((n: any) => Number(n))
            .filter((n: number) => Number.isFinite(n) && n >= 0)
        : undefined;
      if (actionVal === 'create' && rawObj.start_at) {
        return {
          action: 'create',
          title: String(rawObj.title || 'Agenda Usaha'),
          start_at: String(rawObj.start_at),
          end_at: rawObj.end_at ? String(rawObj.end_at) : undefined,
          notes: rawObj.notes ? String(rawObj.notes) : undefined,
          reminder_minutes: remMins && remMins.length > 0 ? remMins : null,
        };
      }
      if (actionVal === 'delete' || actionVal === 'edit_reminder') {
        const target = rawObj.target_title || rawObj.title;
        return {
          action: actionVal,
          title: target ? String(target) : undefined,
          target_title: target ? String(target) : undefined,
          reminder_minutes: remMins !== undefined ? remMins : rawObj.reminder_minutes === null ? null : undefined,
        };
      }
      return null;
    };

    const rawSchedulesArray = Array.isArray(parsed?.schedules)
      ? parsed.schedules
      : Array.isArray(parsed?.schedule)
      ? parsed.schedule
      : null;

    if (isAssistantPersona && rawSchedulesArray) {
      for (const entry of rawSchedulesArray.slice(0, 15)) {
        const parsedEntry = parseScheduleArrayEntry(entry);
        if (parsedEntry) scheduleItems.push(parsedEntry);
      }
    }

    if (
      parsed?.schedule &&
      !Array.isArray(parsed.schedule) &&
      typeof parsed.schedule === 'object' &&
      allowedScheduleActions.includes(parsed.schedule.action)
    ) {
      const remMins = Array.isArray(parsed.schedule.reminder_minutes)
        ? parsed.schedule.reminder_minutes
            .map((n: any) => Number(n))
            .filter((n: number) => Number.isFinite(n) && n >= 0)
        : undefined;

      if (parsed.schedule.action === 'create' && parsed.schedule.start_at) {
        scheduleItem = parseScheduleArrayEntry(parsed.schedule);
      } else if (isAssistantPersona && parsed.schedule.action === 'delete') {
        scheduleItem = {
          action: 'delete',
          title: parsed.schedule.title ? String(parsed.schedule.title) : undefined,
          target_title: parsed.schedule.target_title
            ? String(parsed.schedule.target_title)
            : undefined,
          start_at: parsed.schedule.start_at ? String(parsed.schedule.start_at) : undefined,
        };
      } else if (isAssistantPersona && parsed.schedule.action === 'edit_reminder') {
        scheduleItem = {
          action: 'edit_reminder',
          target_title: parsed.schedule.target_title
            ? String(parsed.schedule.target_title)
            : parsed.schedule.title
            ? String(parsed.schedule.title)
            : undefined,
          reminder_minutes: remMins ?? null,
        };
      } else if (
        isAssistantPersona &&
        (parsed.schedule.action === 'confirm_pending' ||
          parsed.schedule.action === 'cancel_pending')
      ) {
        scheduleItem = { action: parsed.schedule.action };
      }
    }

    if (scheduleItems.length === 0 && scheduleItem?.action === 'create') {
      scheduleItems.push(scheduleItem);
    } else if (scheduleItems.length > 0 && !scheduleItem) {
      scheduleItem = scheduleItems[0];
    }

    const validIntents = isAssistantPersona
      ? ['expense', 'income', 'inquiry', 'schedule', 'general']
      : ['inquiry', 'schedule', 'general'];
    const resolvedIntent = (parsed && validIntents.includes(parsed.intent)) ? parsed.intent : (scheduleItem ? 'schedule' : 'general');
    const validSentiments = ['positive', 'neutral', 'negative'];
    const resolvedSentiment = (parsed && validSentiments.includes(parsed.sentiment)) ? parsed.sentiment : 'neutral';
    const resolvedSummary = (parsed && typeof parsed.summary === 'string') ? parsed.summary : 'Percakapan pengguna';

    const kbMediaIds = extractKbMediaIdsFromOutput(parsed, rawContent);
    const multiBubbleActive = Boolean(persona === 'admin' && !businessContext?.isGroup && businessContext?.multiBubbleReplyEnabled);
    const normalizedReply = hasValidReply
      ? normalizeExtractedReplyBubbles({ rawBubbles: parsed?.reply_bubbles, fallbackReply: String(parsed.reply), multiBubbleEnabled: multiBubbleActive })
      : { reply: 'Memproses perintah pembukuan...' };

    return {
      reply: normalizedReply.reply,
      ...(normalizedReply.replyBubbles ? { reply_bubbles: normalizedReply.replyBubbles } : {}),
      intent: resolvedIntent as any,
      sentiment: resolvedSentiment as any,
      summary: resolvedSummary,
      transaction: singleTransaction,
      transactions: transactionItems,
      schedule: scheduleItem,
      ...(scheduleItems.length > 0 ? { schedules: scheduleItems } : {}),
      finance_mcp: isAssistantPersona
        ? (nativeToolCalls ? (nativeToolCalls.length === 1 ? nativeToolCalls[0] : nativeToolCalls) : parsed?.finance_mcp || null)
        : undefined,
      ...(kbMediaIds.length > 0 ? { kb_media_ids: kbMediaIds } : {}),
      model_used: chatRes.model,
      attempts: chatRes.attempts || 1,
      latency_ms: latencyMs,
      schema_valid: true,
      usage: chatRes.usage,
    };
  } catch (err: any) {
    const latencyMs = Date.now() - startTime;
    throw new Error(`AI extraction error: ${err.message} (${latencyMs}ms)`);
  }
}
