const UUID_PATTERN = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

/**
 * Mengekstrak daftar unik UUID `kb_media_ids` dari objek JSON ter-parse
 * atau dari blok parsial `"kb_media_ids": [...]` saat model gagal mengeluarkan JSON penuh.
 */
export function extractKbMediaIdsFromOutput(
  parsed: any,
  rawContent?: string
): string[] {
  const collected: string[] = [];

  if (Array.isArray(parsed?.kb_media_ids)) {
    for (const id of parsed.kb_media_ids) {
      if (typeof id === 'string' && id.trim()) {
        collected.push(id.trim());
      }
    }
  }

  if (collected.length === 0 && typeof rawContent === 'string' && rawContent.includes('kb_media_ids')) {
    const arrMatch = rawContent.match(/"kb_media_ids"\s*:\s*\[([^\]]*)\]/i);
    if (arrMatch && arrMatch[1]) {
      const uuids = arrMatch[1].match(UUID_PATTERN) || [];
      for (const u of uuids) {
        collected.push(u.trim());
      }
    }
  }

  return Array.from(new Set(collected));
}

/**
 * Membersihkan penanda internal `[KB_MEDIA_ID: ...]` jika model tidak sengaja menyalinnya ke teks balasan.
 */
export function stripLeakedKbMediaMarkers(text: string): string {
  if (!text) return text;
  return text
    .replace(/\s*\[KB_MEDIA_ID\s*:[^\]]*\]/gi, '')
    .replace(/\(\s*(?:seperti\s+)?KB_MEDIA_ID[^)]*\)/gi, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}
