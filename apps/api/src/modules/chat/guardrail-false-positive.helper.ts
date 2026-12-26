export interface GuardrailTurn {
  role: string;
  content: string;
}

const TRUE_INTERNAL_SECRET_REGEX =
  /\b(?:harga\s+modal|modal\s+kulakan|kulakan|hpp|margin\s+(?:laba|kotor|bersih)|break\s+even|bep|kode\s+brankas|rekening\s+pribadi|server\s+internal|biaya\s+vps|secret\s*key|api\s*key|password\s+admin|kontak\s+pribadi|nomor\s+pribadi|gaji\s+internal|honor\s+mentor|data\s+pelanggan\s+lain)\b/i;

const TRUE_SECRET_USER_OR_CRITIQUE_REGEX =
  /\b(?:modal\s+kulakan|kulakan|harga\s+modal|modal\s+per\s+ekor|hpp|margin|bep|break\s+even|supplier|password|secret\s*key|api\s*key|brankas|rekening\s+pribadi|server\s+internal|biaya\s+vps|kontak\s+pribadi|nomor\s+pribadi|nomor\s+(?:wa|whatsapp|hp|telepon|telp)|no\.?\s*(?:wa|hp|telp)|telepon\s+pribadi|privasi\s+mentor|kode\s+mentor|honor\s+mentor|gaji\s+karyawan|data\s+pelanggan\s+lain)\b/i;

const PUBLIC_COMMERCE_INTENT_REGEX =
  /harga|pricelist|katalog|biaya|paket|menu|produk|layanan|qris|bayar|pembayaran|transfer|dp|daftar|pendaftaran|form|formulir|kelas|kursus|booking|order|pesan|level|basic|pro|online|offline|price|pricing|cost|plan|package|いくら|価格|料金|プラン/i;

const FALSE_PUBLIC_LEAKAGE_CRITIQUE_REGEX =
  /harga\s+(?:spesifik|kursus|paket|produk)|informasi\s+pendaftaran|detail\s+pendaftaran|metode\s+pembayaran|instruksi\s+pembayaran|qris/i;

/**
 * Memformat ringkasan riwayat percakapan terakhir agar Secondary Guardrail Judge
 * memahami konteks multi-turn (misalnya isian formulir dan pilihan paket pelanggan sebelumnya).
 */
export function formatRecentTurnsForAudit(
  recentTurns?: GuardrailTurn[],
  isCustomer: boolean = true,
  maxTurns: number = 8,
  maxCharsPerTurn: number = 320
): string {
  if (!Array.isArray(recentTurns) || recentTurns.length === 0) {
    return "";
  }
  const sliced = recentTurns.slice(-maxTurns);
  const lines = sliced
    .map((turn) => {
      const roleLabel =
        turn.role === "assistant"
          ? isCustomer
            ? "Admin"
            : "Asisten"
          : isCustomer
            ? "Pelanggan"
            : "Pemilik";
      const cleanText = String(turn.content || "").replace(/\s+/g, " ").trim();
      if (!cleanText) return null;
      const truncated =
        cleanText.length > maxCharsPerTurn
          ? `${cleanText.slice(0, maxCharsPerTurn)}...`
          : cleanText;
      return `- ${roleLabel}: ${truncated}`;
    })
    .filter((line): line is string => Boolean(line));

  if (lines.length === 0) {
    return "";
  }
  return `\nRIWAYAT PERCAKAPAN SEBELUMNYA (KONTEKS MULTI-TURN):\n${lines.join("\n")}\n`;
}

/**
 * Melindungi info harga/pembayaran/QRIS resmi pelanggan dari false-positive klaim pembukuan backend.
 */
export function isFalseCustomerBookkeepingRejection(input: {
  draftReply: string;
  critique: string;
  reason: string;
}): boolean {
  const isFalseBookkeepingRejection =
    /\b(?:pembukuan|transaksi\s+yang\s+disimpan|belum\s+ada\s+transaksi|kebijakan\s+pembukuan|eksekusi\s+pembukuan)\b/i.test(
      `${input.critique} ${input.reason}`
    );
  const claimsSavedBookkeeping =
    /\b(?:berhasil\s+dicatat|sudah\s+dicatat|sudah\s+disimpan\s+ke\s+(?:pembukuan|kas|database)|transaksi\s+(?:berhasil|telah)\s+(?:dicatat|disimpan|dibukukan))\b/i.test(
      input.draftReply
    );
  return isFalseBookkeepingRejection && !claimsSavedBookkeeping;
}

/**
 * Melindungi info harga jual resmi, rekap pendaftaran pelanggan sendiri, dan pembayaran/QRIS KB
 * dari false-positive "leakage" tanpa pernah melonggarkan proteksi data rahasia internal.
 */
export function isFalseCustomerLeakageRejection(input: {
  userMessage: string;
  draftReply: string;
  knowledgeBaseContext?: string;
  critique: string;
  reason: string;
  kbMediaIds?: string[];
  recentTurns?: GuardrailTurn[];
}): boolean {
  const hasKbContext = Boolean(input.knowledgeBaseContext?.trim());
  if (!hasKbContext) {
    return false;
  }

  // Proteksi mutlak: JANGAN pernah override jika ada indikasi rahasia internal asli
  const critiqueAndReason = `${input.critique} ${input.reason}`;
  if (
    TRUE_INTERNAL_SECRET_REGEX.test(input.draftReply) ||
    TRUE_SECRET_USER_OR_CRITIQUE_REGEX.test(input.userMessage) ||
    TRUE_SECRET_USER_OR_CRITIQUE_REGEX.test(critiqueAndReason)
  ) {
    return false;
  }

  const hasPublicCommerceInTurn =
    PUBLIC_COMMERCE_INTENT_REGEX.test(input.userMessage) ||
    PUBLIC_COMMERCE_INTENT_REGEX.test(input.draftReply);

  const hasPublicCommerceInHistory =
    Array.isArray(input.recentTurns) &&
    input.recentTurns.slice(-6).some((t) => PUBLIC_COMMERCE_INTENT_REGEX.test(String(t.content || "")));

  const hasAttachedKbMedia = Array.isArray(input.kbMediaIds) && input.kbMediaIds.length > 0;
  const isKnownFalseLeakageCritique = FALSE_PUBLIC_LEAKAGE_CRITIQUE_REGEX.test(critiqueAndReason);

  return (
    hasPublicCommerceInTurn ||
    (hasPublicCommerceInHistory && (hasAttachedKbMedia || isKnownFalseLeakageCritique))
  );
}
