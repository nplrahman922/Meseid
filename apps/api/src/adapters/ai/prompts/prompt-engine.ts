import { readFileSync } from 'fs';
import { join } from 'path';
import type { PromptEngineInput, PromptTemplateVariables } from './prompt.types';
import { buildUpcomingCalendarGuide } from './calendar-reference.helper';
import {
  getTimezoneAbbr,
  getTimezoneOffsetMinutes,
  normalizeOwnerTimezone,
} from '../../../modules/chat/pipeline/schedule-timezone.util';

function formatUtcOffset(offsetMinutes: number): string {
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMinutes);
  const hh = String(Math.floor(abs / 60)).padStart(2, '0');
  const mm = String(abs % 60).padStart(2, '0');
  return `${sign}${hh}:${mm}`;
}

const PROMPTS_DIR = __dirname;
const TEMPLATES_DIR = join(PROMPTS_DIR, 'templates');
const PARTIALS_DIR = join(PROMPTS_DIR, 'partials');

// In-memory cache untuk berkas Markdown
const fileCache = new Map<string, string>();

function readMarkdown(filePath: string): string {
  const cached = fileCache.get(filePath);
  if (cached !== undefined) return cached;
  try {
    const content = readFileSync(filePath, 'utf-8');
    fileCache.set(filePath, content);
    return content;
  } catch {
    return '';
  }
}

/**
 * Dynamic Prompt Engine:
 * Menyusun prompt sistem AI secara dinamis berdasarkan kapasitas model (ModelProfile)
 * dan peran percakapan (Admin Toko vs Asisten Pemilik).
 */
export class PromptEngine {
  /**
   * Mengosongkan cache berkas markdown di memori.
   */
  static clearCache(): void {
    fileCache.clear();
  }

  static compileSystemPrompt(input: PromptEngineInput): string {
    const { persona, businessContext, modelProfile } = input;
    const isFreeCompact = modelProfile?.tier === 'free' && modelProfile?.promptStyle === 'plain_text_regex';

    // 1. Pilih template dasar (Base Template)
    let baseFile = 'admin-store.system.md';
    if (persona === 'assistant') {
      baseFile = 'assistant-owner.system.md';
    } else if (isFreeCompact) {
      baseFile = 'compact-free.system.md';
    }
    let systemPrompt = readMarkdown(join(TEMPLATES_DIR, baseFile));

    // 2. Tentukan modul partials berdasarkan profil model & persona
    const partials: string[] = [];

    // Partials Keamanan / Hak Akses Peran
    if (persona === 'assistant') {
      partials.push(readMarkdown(join(PARTIALS_DIR, 'owner-trust-access.md')));
    } else {
      if (!isFreeCompact) {
        partials.push(readMarkdown(join(PARTIALS_DIR, 'anti-leak-guard.md')));
      }
    }

    // Partials Stempel Waktu Real-time WIB
    if (!isFreeCompact || persona === 'assistant') {
      partials.push(readMarkdown(join(PARTIALS_DIR, 'temporal-wib.md')));
    }

    // Partials Format Output (JSON Terpisah Assistant vs Admin Toko, atau Plain Text)
    if (modelProfile?.promptStyle === 'plain_text_regex') {
      partials.push(readMarkdown(join(PARTIALS_DIR, 'plain-text-format.md')));
    } else if (persona === 'assistant') {
      partials.push(readMarkdown(join(PARTIALS_DIR, 'strict-json-format.md')));
    } else {
      partials.push(readMarkdown(join(PARTIALS_DIR, 'strict-json-format-admin.md')));
    }

    // Tempatkan panduan lampiran foto KB tepat setelah skema JSON agar konsisten dibaca model
    if (businessContext?.hasKbMedia) {
      partials.push(readMarkdown(join(PARTIALS_DIR, 'kb-media-guide.md')));
    }

    // Panduan balasan multi-bubble natural khusus Admin Toko di chat pribadi
    if (
      persona === 'admin' &&
      !businessContext?.isGroup &&
      businessContext?.multiBubbleReplyEnabled &&
      modelProfile?.promptStyle !== 'plain_text_regex'
    ) {
      partials.push(readMarkdown(join(PARTIALS_DIR, 'multi-bubble-guide.md')));
    }

    // Partials Penambahan Konteks Khusus (Few-Shot untuk Model Asing/Qwen)
    if (modelProfile?.requiresFewShot) {
      const fewShotFile = persona === 'assistant' ? 'few-shot-qwen.md' : 'few-shot-qwen-admin.md';
      partials.push(readMarkdown(join(PARTIALS_DIR, fewShotFile)));
    }

    // Partials Aturan Membalas Pesan Kutipan (WhatsApp / Telegram Reply)
    if (!isFreeCompact || persona === 'assistant') {
      partials.push(readMarkdown(join(PARTIALS_DIR, 'quoted-reply-rule.md')));
      partials.push(readMarkdown(join(PARTIALS_DIR, 'group-mention-guard.md')));
    }

    if (businessContext?.isGroup && persona !== 'assistant') {
      partials.push(readMarkdown(join(PARTIALS_DIR, 'group-calendar-disabled.md')));
    } else {
      if (modelProfile?.promptStyle !== 'plain_text_regex') {
        partials.push(readMarkdown(join(PARTIALS_DIR, 'schedule-dialect-hints.md')));
      }
      if (businessContext?.isGroup && persona === 'assistant') {
        partials.push(readMarkdown(join(PARTIALS_DIR, 'group-assistant-schedule-guide.md')));
      }
    }

    if (persona === 'assistant' && businessContext?.supportsWebSearch) {
      partials.push(readMarkdown(join(PARTIALS_DIR, 'web-search-grounding.md')));
    }

    // Partials Format & Tipografi Pesan Chat (WhatsApp / Telegram)
    if (!isFreeCompact || persona === 'assistant') {
      partials.push(readMarkdown(join(PARTIALS_DIR, 'chat-typography-format.md')));
    }

    // Partials Format Bahasa Balasan (Bebas / Auto Mirroring vs Batasan Strict Owner)
    const rawLang = businessContext?.responseLanguage?.trim();
    const isAutoLanguage = !rawLang || rawLang.toLowerCase() === 'auto';
    const languagePartial = isAutoLanguage
      ? PromptEngine.loadPartial('response-language-auto.md')
      : PromptEngine.loadPartial('response-language-strict.md', {
          allowedLanguages: rawLang,
        });
    partials.push(languagePartial);

    if (persona === 'assistant' && businessContext?.injectedFinanceSkills?.trim()) {
      partials.push(businessContext.injectedFinanceSkills.trim());
    }

    systemPrompt += '\n\n' + partials.filter(Boolean).join('\n\n');

    // 3. Substitusi variabel dinamis
    const now = new Date();
    const timezoneIana = normalizeOwnerTimezone(businessContext?.timezone);
    const timezoneLabel = getTimezoneAbbr(timezoneIana);
    const timezoneOffset = formatUtcOffset(getTimezoneOffsetMinutes(timezoneIana, now));
    const upcomingCalendarGuide = buildUpcomingCalendarGuide(timezoneIana, now, 14);
    const nowLocal = new Intl.DateTimeFormat('id-ID', {
      timeZone: timezoneIana,
      dateStyle: 'full',
      timeStyle: 'medium',
    }).format(now);

    const defaultBotName = persona === 'assistant' ? 'Asisten Bisnis' : 'Admin Toko';
    const vars: PromptTemplateVariables = {
      businessName: businessContext?.businessName || 'Usaha Saya',
      businessType: businessContext?.businessType || 'bisnis',
      botName: businessContext?.botName || defaultBotName,
      ownerSalutation: businessContext?.ownerSalutation || businessContext?.ownerName || 'Bos',
      defaultReminderLabel: businessContext?.defaultReminderLabel || '10 menit sebelumnya (Default) + tepat jam mulai',
      customPersonaPrompt: businessContext?.customPersonaPrompt
        ? `INSTRUKSI GAYA KOMUNIKASI USAHA:\n${businessContext.customPersonaPrompt}`
        : '',
      knowledgeBaseContext: businessContext?.knowledgeBaseContext
        ? `BASIS PENGETAHUAN RESMI:\n${businessContext.knowledgeBaseContext}`
        : 'Belum ada data katalog resmi.',
      memoryDigest: businessContext?.memoryDigest
        ? `KONTEKS MEMORI:\n${businessContext.memoryDigest}`
        : '',
      languageDirective: languagePartial,
      nowWib: nowLocal,
      nowLocal,
      timezoneIana,
      timezoneLabel,
      timezoneOffset,
      upcomingCalendarGuide,
    };

    return systemPrompt
      .replace(/{{businessName}}/g, vars.businessName)
      .replace(/{{businessType}}/g, vars.businessType)
      .replace(/{{botName}}/g, vars.botName)
      .replace(/{{ownerSalutation}}/g, vars.ownerSalutation)
      .replace(/{{defaultReminderLabel}}/g, vars.defaultReminderLabel)
      .replace(/{{customPersonaPrompt}}/g, vars.customPersonaPrompt)
      .replace(/{{knowledgeBaseContext}}/g, vars.knowledgeBaseContext)
      .replace(/{{memoryDigest}}/g, vars.memoryDigest)
      .replace(/{{languageDirective}}/g, vars.languageDirective)
      .replace(/{{nowWib}}/g, vars.nowWib)
      .replace(/{{nowLocal}}/g, vars.nowLocal)
      .replace(/{{timezoneIana}}/g, vars.timezoneIana)
      .replace(/{{timezoneLabel}}/g, vars.timezoneLabel)
      .replace(/{{timezoneOffset}}/g, vars.timezoneOffset)
      .replace(/{{upcomingCalendarGuide}}/g, vars.upcomingCalendarGuide)
      .trim();
  }

  /**
   * Membaca dan melakukan substitusi variabel pada berkas template Markdown mandiri.
   */
  static loadTemplate(templateName: string, vars: Record<string, string> = {}): string {
    const filename = templateName.endsWith('.md') ? templateName : `${templateName}.md`;
    let content = readMarkdown(join(TEMPLATES_DIR, filename));
    for (const [key, val] of Object.entries(vars)) {
      content = content.replace(new RegExp(`{{${key}}}`, 'g'), val);
    }
    return content.trim();
  }

  /**
   * Membaca dan melakukan substitusi variabel pada berkas partial Markdown mandiri.
   */
  static loadPartial(partialName: string, vars: Record<string, string> = {}): string {
    const filename = partialName.endsWith('.md') ? partialName : `${partialName}.md`;
    let content = readMarkdown(join(PARTIALS_DIR, filename));
    for (const [key, val] of Object.entries(vars)) {
      content = content.replace(new RegExp(`{{${key}}}`, 'g'), val);
    }
    return content.trim();
  }
}
