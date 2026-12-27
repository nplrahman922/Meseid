import type { Tx } from "../../../../db/client";

export interface PublicKbEntryForFollowup {
  category: string;
  title: string;
  content: string;
  is_internal?: boolean;
}

const PRIORITY_CATEGORY_RE = /(produk|menu|harga|paket|layanan|jasa|kursus|kelas|servis|katalog|order|booking|daftar)/i;

function extractKeywords(text: string): string[] {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3);
  return Array.from(new Set(words)).slice(0, 60);
}

/**
 * Menyaring dan merangking entri Knowledge Base PUBLIK (is_internal = false) agar relevan
 * dengan isi chat pelanggan dan tetap hemat token (<= maxChars karakter).
 */
export function rankAndFormatKbForFollowup(
  entries: PublicKbEntryForFollowup[],
  transcriptText: string,
  options?: { maxEntries?: number; maxChars?: number }
): string {
  const maxEntries = options?.maxEntries ?? 15;
  const maxChars = options?.maxChars ?? 2400;

  // Fail-closed: JANGAN PERNAH sertakan catatan internal bisnis (is_internal = true)
  const publicOnly = entries.filter((e) => e.is_internal !== true);
  if (publicOnly.length === 0) return "";

  const keywords = extractKeywords(transcriptText);

  const scored = publicOnly.map((entry, idx) => {
    const titleLower = (entry.title || "").toLowerCase();
    const catLower = (entry.category || "").toLowerCase();
    const bodyLower = (entry.content || "").toLowerCase();

    let score = PRIORITY_CATEGORY_RE.test(`${catLower} ${titleLower}`) ? 3 : 0;
    for (const kw of keywords) {
      if (titleLower.includes(kw)) score += 4;
      else if (catLower.includes(kw)) score += 2;
      else if (bodyLower.includes(kw)) score += 1;
    }

    return { entry, score, idx };
  });

  scored.sort((a, b) => b.score - a.score || a.idx - b.idx);

  const lines: string[] = [];
  let totalChars = 0;

  for (const item of scored.slice(0, maxEntries)) {
    const cleanTitle = String(item.entry.title || "").trim();
    const cleanCat = String(item.entry.category || "umum").trim();
    const cleanBody = String(item.entry.content || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 220);

    if (!cleanTitle && !cleanBody) continue;
    const line = `- [${cleanCat}] ${cleanTitle}: ${cleanBody}`;

    if (totalChars + line.length + 1 > maxChars) {
      const remaining = maxChars - totalChars;
      if (remaining > 45) {
        lines.push(`${line.slice(0, remaining - 3)}...`);
      }
      break;
    }

    lines.push(line);
    totalChars += line.length + 1;
  }

  return lines.join("\n");
}

/**
 * Mengambil entri Knowledge Base publik milik tenant (terisolasi owner_id) untuk konteks evaluasi prospek.
 */
export async function loadOwnerFollowupKbContext(
  tx: Tx,
  ownerId: string,
  transcriptText: string
): Promise<string> {
  const rows = await tx<PublicKbEntryForFollowup[]>`
    SELECT category, title, content, is_internal
    FROM knowledge_base
    WHERE owner_id = ${ownerId}::uuid
      AND is_internal = false
    ORDER BY updated_at DESC
    LIMIT 60;
  `;

  return rankAndFormatKbForFollowup(rows, transcriptText, {
    maxEntries: 15,
    maxChars: 2400,
  });
}
