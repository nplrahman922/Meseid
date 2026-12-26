export const MAX_BOT_REPLY_BUBBLES = 3;

/**
 * Menormalkan daftar bubble balasan untuk pengiriman berurutan di WhatsApp / Telegram.
 */
export function resolveOrderedReplyBubbles(
  replyText?: string,
  replyBubbles?: string[]
): string[] {
  if (Array.isArray(replyBubbles) && replyBubbles.length > 0) {
    const cleaned = replyBubbles
      .filter((b): b is string => typeof b === 'string')
      .map((b) => b.trim())
      .filter((b) => b.length > 0)
      .slice(0, MAX_BOT_REPLY_BUBBLES);
    if (cleaned.length > 0) {
      return cleaned;
    }
  }
  const single = typeof replyText === 'string' ? replyText.trim() : '';
  return single ? [single] : [];
}

/**
 * Menentukan indeks bubble tempat lampiran foto KB (QRIS / poster / katalog) dipasangkan.
 * - 1 bubble -> indeks 0
 * - 2 atau 3 bubble -> indeks 1 (setelah bubble pengantar/rekap, menyatu dengan template/detail)
 */
export function pickImageBubbleIndex(bubbles: string[]): number {
  return bubbles.length >= 2 ? 1 : 0;
}

/**
 * Menghitung jeda mengetik natural antar-bubble (800ms - 1800ms).
 */
export function calculateInterBubbleDelayMs(nextBubbleText: string): number {
  const len = nextBubbleText ? nextBubbleText.length : 0;
  return Math.min(1800, Math.max(800, 600 + Math.round(len * 4)));
}
