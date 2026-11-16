/**
 * Parser instruksi pengingat (reminder) opsional dari pesan chat Owner saat membuat jadwal.
 */

export interface ParsedReminderInstruction {
  hasExplicitReminder: boolean;
  isResetToDefault: boolean;
  leadMinutes: number[] | null; // null = tidak disebut / ikuti default, [] = nonaktif pra-acara
}

function normalizeLeadMinutes(minutes: number[]): number[] {
  const unique = Array.from(
    new Set(
      minutes
        .map((m) => Math.round(m))
        .filter((m) => Number.isFinite(m) && m > 0 && m <= 10080)
    )
  );
  return unique.sort((a, b) => b - a);
}

function extractOffsetsFromText(text: string): number[] {
  const found: number[] = [];
  const regex =
    /(\d{1,4})\s*(menit|mnt|m\b|jam|j\b|hari)\s*(?:sebelumnya|sebelum|sblm|lagi|awal)?/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const val = parseInt(match[1]!, 10);
    const unit = (match[2] || "").toLowerCase();
    if (!Number.isFinite(val) || val <= 0) continue;
    if (unit.startsWith("hari")) found.push(val * 1440);
    else if (unit === "jam" || unit === "j") found.push(val * 60);
    else found.push(val);
  }
  return normalizeLeadMinutes(found);
}

export class ScheduleReminderParser {
  /**
   * Menghapus klausa instruksi pengingat agar judul acara hasil parser tetap bersih.
   */
  static stripReminderClause(text: string): string {
    return text
      .replace(/(?:tanpa|tidak usah|nggak usah|gak usah|nonaktifkan|matikan|hapus)\s+(?:pengingat|reminder|notif(?:ikasi)?)/gi, "")
      .replace(/(?:ikuti|pakai|reset(?:\s+ke)?)\s+(?:pengingat\s+)?default/gi, "")
      .replace(/(?:ingatkan|ingetin|pengingat|reminder|notif(?:ikasi)?|alarm)\s*[:=]?\s*\d{1,4}\s*(?:menit|mnt|m\b|jam|j\b|hari)\s*(?:sebelumnya|sebelum|sblm|lagi|awal)?/gi, "")
      .replace(/\b\d{1,4}\s*(?:menit|mnt|jam|hari)\s*(?:sebelumnya|sebelum|sblm)\b/gi, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  /**
   * Mengekstrak preferensi pengingat yang ikut ditulis saat Owner membuat jadwal lewat chat.
   */
  static parseFromCreateText(message: string): ParsedReminderInstruction {
    if (/(?:tanpa|tidak usah|nggak usah|gak usah|nonaktifkan|matikan|hapus)\s+(?:pengingat|reminder|notif)/i.test(message)) {
      return { hasExplicitReminder: true, isResetToDefault: false, leadMinutes: [] };
    }

    if (/(?:ikuti|pakai|reset(?:\s+ke)?)\s+(?:pengingat\s+)?default/i.test(message)) {
      return { hasExplicitReminder: true, isResetToDefault: true, leadMinutes: null };
    }

    const reminderClause = message.match(
      /(?:ingatkan|ingetin|pengingat|reminder|notif(?:ikasi)?|alarm)\s*[:=]?\s*([^,\n]+)$/i
    );
    if (reminderClause?.[1]) {
      const parsed = extractOffsetsFromText(reminderClause[1]);
      if (parsed.length > 0) {
        return { hasExplicitReminder: true, isResetToDefault: false, leadMinutes: parsed };
      }
    }

    const prePhrase = message.match(
      /(\d{1,4}\s*(?:menit|mnt|jam|hari)\s*(?:sebelumnya|sebelum|sblm))/i
    );
    if (prePhrase?.[1]) {
      const parsed = extractOffsetsFromText(prePhrase[1]);
      if (parsed.length > 0) {
        return { hasExplicitReminder: true, isResetToDefault: false, leadMinutes: parsed };
      }
    }

    return { hasExplicitReminder: false, isResetToDefault: false, leadMinutes: null };
  }
}
