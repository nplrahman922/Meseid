/**
 * Resolver tunggal untuk menentukan panggilan / sapaan personal per-owner.
 * Prioritas:
 * 1. Aturan panggilan khusus di assistant_persona_prompt (Persona Bot)
 * 2. Nama pemilik di owners.owner_name
 * 3. Fallback netral "Bos" hanya jika keduanya belum dikonfigurasi
 */

export interface OwnerSalutationInput {
  assistantPersonaPrompt?: string | null;
  ownerName?: string | null;
  senderName?: string | null;
}

function pickPrimarySalutationOption(raw: string): string {
  const options = raw
    .split(/\s+(?:atau|or)\s+|\s*\/\s*/i)
    .map((part) => part.trim())
    .filter(Boolean);
  return options[0] || raw;
}

function cleanSalutation(raw?: string | null, fallbackName?: string | null): string | null {
  if (!raw) return null;
  const primaryOption = pickPrimarySalutationOption(raw);
  const resolvedPlaceholder = fallbackName?.trim()
    ? primaryOption
        .replace(/\(\s*(?:nama\s*(?:whatsapp|wa)?|name)\s*\)/gi, ` ${fallbackName.trim()} `)
        .replace(/\{\s*(?:nama(?:_whatsapp)?|name)\s*\}/gi, ` ${fallbackName.trim()} `)
    : primaryOption
        .replace(/\(\s*(?:nama\s*(?:whatsapp|wa)?|name)\s*\)/gi, " ")
        .replace(/\{\s*(?:nama(?:_whatsapp)?|name)\s*\}/gi, " ");

  const cleaned = resolvedPlaceholder
    .replace(/^[\s"'“”]+|[\s"'“”.,;:!?]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned || cleaned.length > 40) return null;
  return cleaned;
}

export function resolveOwnerSalutation(input: OwnerSalutationInput): string {
  const displayFallback = input.senderName || input.ownerName;
  const prompt = input.assistantPersonaPrompt?.trim();
  if (prompt) {
    // Cek bagian Aturan Khusus terlebih dahulu bila tersedia
    const rulesMatch = prompt.match(/Aturan Khusus:\s*([\s\S]+)$/i);
    const searchScope = rulesMatch?.[1] || prompt;

    const quotedSapaan = searchScope.match(/sapaan(?:\s+hormat)?\s*[:=]?\s*["“']([^"”']+)["”']/i);
    const q1 = cleanSalutation(quotedSapaan?.[1], displayFallback);
    if (q1) return q1;

    const panggilMatch = searchScope.match(
      /(?:panggil|sebut|sapa)\s+(?:bos|pemilik(?:\s+usaha)?|owner|saya|aku)\s+(?:dengan\s+|sebagai\s+|pakai\s+)?(?:sebutan\s+|panggilan\s+|sapaan\s+)?["“']?([^"”'.,;\n]+)["”']?/i
    );
    const q2 = cleanSalutation(panggilMatch?.[1], displayFallback);
    if (q2) return q2;

    const useCallMatch = searchScope.match(
      /(?:gunakan|pakai)\s+(?:panggilan|sapaan|sebutan)(?:\s+khusus)?\s*[:=]?\s*["“']?([^"”'.,;\n]+)["”']?/i
    );
    const q3 = cleanSalutation(useCallMatch?.[1], displayFallback);
    if (q3) return q3;
  }

  const ownerName = cleanSalutation(input.ownerName);
  if (ownerName) return ownerName;

  return "Bos";
}
