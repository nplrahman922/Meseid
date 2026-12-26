import { ChatStylerFormatter } from '../formatter/chat-styler.formatter';
import { JsonParser } from '../parser/json-parser';
import { stripLeakedKbMediaMarkers } from './kb-media-id.extractor';

export const MAX_REPLY_BUBBLES = 3;
const MIN_STANDALONE_BUBBLE_CHARS = 12;

/**
 * Membersihkan penanda internal `[BUBBLE_TERPISAH]` dan `[KB_MEDIA_ID: ...]`
 * agar tidak pernah bocor ke teks balasan pelanggan.
 */
export function stripLeakedInternalPromptMarkers(text: string): string {
  if (!text) return text;
  return stripLeakedKbMediaMarkers(text)
    .replace(/\s*\[BUBBLE_TERPISAH\]/gi, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

/**
 * Menormalkan array `reply_bubbles` dari output JSON AI:
 * - Hanya aktif bila `multiBubbleEnabled === true`.
 * - Membersihkan artefak JSON/marker internal dan membuang item kosong.
 * - Menggabungkan fragmen terlalu pendek (< 12 char) agar tidak terasa seperti spam serpihan.
 * - Membatasi keras maksimal 3 bubble per giliran balasan.
 * - Mengembalikan `bubbles` (undefined jika hanya <= 1 bubble) serta `joinedReply` utuh.
 */
export function normalizeExtractedReplyBubbles(params: {
  rawBubbles: unknown;
  fallbackReply: string;
  multiBubbleEnabled: boolean;
  maxBubbles?: number;
}): { reply: string; replyBubbles?: string[] } {
  const cleanFallback = ChatStylerFormatter.format(
    stripLeakedInternalPromptMarkers(JsonParser.sanitizeRawAiReply(params.fallbackReply || ''))
  );

  if (!params.multiBubbleEnabled || !Array.isArray(params.rawBubbles) || params.rawBubbles.length === 0) {
    return { reply: cleanFallback };
  }

  const maxAllowed = Math.max(1, Math.min(params.maxBubbles ?? MAX_REPLY_BUBBLES, MAX_REPLY_BUBBLES));
  const cleanedItems = params.rawBubbles
    .filter((item): item is string => typeof item === 'string')
    .map((item) =>
      ChatStylerFormatter.format(stripLeakedInternalPromptMarkers(JsonParser.sanitizeRawAiReply(item)))
    )
    .filter((item) => item.length > 0 && item !== '...' && !item.includes('Tulis balasan langsung'));

  if (cleanedItems.length <= 1) {
    return { reply: cleanedItems[0] || cleanFallback };
  }

  // Gabungkan fragmen sangat pendek ke tetangganya supaya tidak memecah salam/tanda baca aneh
  const mergedShort: string[] = [];
  for (const item of cleanedItems) {
    if (mergedShort.length > 0 && item.length < MIN_STANDALONE_BUBBLE_CHARS) {
      mergedShort[mergedShort.length - 1] = `${mergedShort[mergedShort.length - 1]}\n\n${item}`;
    } else if (mergedShort.length === 1 && mergedShort[0]!.length < MIN_STANDALONE_BUBBLE_CHARS) {
      mergedShort[0] = `${mergedShort[0]}\n\n${item}`;
    } else {
      mergedShort.push(item);
    }
  }

  // Hard cap maksimal 3 bubble: gabungkan sisa ke bubble terakhir
  const capped =
    mergedShort.length <= maxAllowed
      ? mergedShort
      : [
          ...mergedShort.slice(0, maxAllowed - 1),
          mergedShort.slice(maxAllowed - 1).join('\n\n'),
        ];

  if (capped.length <= 1) {
    return { reply: capped[0] || cleanFallback };
  }

  return {
    reply: capped.join('\n\n'),
    replyBubbles: capped,
  };
}

/**
 * Menormalkan dan memformat `reply_bubbles` akhir di ReplyFinalizer.
 * Jika balasan akhir telah ditimpa oleh Guardrail / Booking / MCP sehingga tidak lagi cocok
 * dengan gabungan bubble asli, otomatis fallback ke 1 bubble (`undefined`).
 */
export function resolveFinalReplyBubbles(params: {
  enabled: boolean;
  isGroup: boolean;
  persona: 'assistant' | 'admin';
  rawBubbles?: unknown;
  finalReply: string;
  originalDraftReply?: string;
  styleBubble: (text: string) => string;
}): string[] | undefined {
  if (!params.enabled || params.isGroup || params.persona !== 'admin') {
    return undefined;
  }
  if (!Array.isArray(params.rawBubbles) || params.rawBubbles.length < 2) {
    return undefined;
  }

  // Jika finalReply berubah drastis (mis. ditimpa Guardrail/Booking/Fallback), paksa 1 bubble
  const styledBubbles = params.rawBubbles
    .filter((b): b is string => typeof b === 'string' && b.trim().length > 0)
    .map((b) => params.styleBubble(stripLeakedInternalPromptMarkers(b)))
    .filter((b) => b.length > 0)
    .slice(0, MAX_REPLY_BUBBLES);

  if (styledBubbles.length < 2) {
    return undefined;
  }

  const normalizedFinal = params.finalReply.replace(/\s+/g, ' ').trim();
  const normalizedJoined = styledBubbles.join(' ').replace(/\s+/g, ' ').trim();
  if (normalizedFinal !== normalizedJoined) {
    // Izinkan beda tipis karena styling/whitespace, tetapi tolak jika isinya sudah diganti total
    const minLen = Math.min(normalizedFinal.length, normalizedJoined.length);
    const maxLen = Math.max(normalizedFinal.length, normalizedJoined.length);
    if (maxLen === 0 || minLen / maxLen < 0.8) {
      return undefined;
    }
    const probe = styledBubbles[0]!.replace(/\s+/g, ' ').trim().slice(0, 24);
    if (probe && !normalizedFinal.includes(probe)) {
      return undefined;
    }
  }

  return styledBubbles;
}
