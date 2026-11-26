import { ScheduleReminderParser } from "./schedule-reminder.parser";
import { parseExplicitDurationMinutes } from "./schedule-duration.parser";

export interface RelativeParsedTimeRange {
  startAt: string;
  endAt: string;
  extractedTitle: string;
  durationMinutes?: number;
  hasExplicitDurationOrRange?: boolean;
}

const RELATIVE_WORDS: Record<string, number> = {
  satu: 1, dua: 2, tiga: 3, empat: 4, lima: 5, enam: 6,
  tujuh: 7, delapan: 8, sembilan: 9, sepuluh: 10, sebelas: 11, "dua belas": 12,
};

const RELATIVE_TIME_RE =
  /\b(?:(setengah|sejam)|(\d+(?:[.,]\d+)?)|(satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh|sebelas|dua\s+belas))\s*(?:(jam|menit)\s+)?(?:lagi|ke\s*depan|kedepan|mendatang|berikutnya)(?:\s+dari\s+sekarang)?\b/i;

export function extractExplicitLabelledTitle(text: string): string | null {
  const stripped = ScheduleReminderParser.stripReminderClause(text);
  const labelled = stripped.match(
    /\b(?:nama\s+agenda|dengan\s+judul|judul(?:\s+acara|\s+kegiatan|\s+meeting|\s+rapat|\s+layanan)?|nama\s+acara|tema)\s*(?:[:=]\s*|\s+)([^\n,;]+)/i
  );
  if (!labelled || !labelled[1]) return null;
  const cleaned = labelled[1]
    .replace(/\s+(?:besok|lusa|hari ini)?\s*(?:pukul|jam|pkl\.?)\s*\d{1,2}.*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
  if (cleaned.length < 2) return null;
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

/**
 * Mengekstrak waktu relatif bahasa Indonesia (mis. "1 jam lagi", "1 jam kedepan",
 * "30 menit lagi", "setengah jam kedepan") relatif terhadap referenceDate.
 */
export function parseRelativeScheduleTime(
  text: string,
  referenceDate: Date = new Date()
): RelativeParsedTimeRange | null {
  const match = text.match(RELATIVE_TIME_RE);
  if (!match) return null;

  const special = match[1]?.toLowerCase();
  const spelled = match[3]?.toLowerCase().replace(/\s+/g, " ");
  const unit = (match[4] || (special === "sejam" ? "jam" : "")).toLowerCase();
  if (!unit) return null;

  const rawQty =
    special === "setengah"
      ? 0.5
      : special === "sejam"
      ? 1
      : spelled && RELATIVE_WORDS[spelled] !== undefined
      ? RELATIVE_WORDS[spelled]!
      : parseFloat((match[2] || "0").replace(",", "."));

  if (!Number.isFinite(rawQty) || rawQty <= 0) return null;

  const offsetMinutes = unit === "jam" ? Math.round(rawQty * 60) : Math.round(rawQty);
  if (offsetMinutes < 1 || offsetMinutes > 10080 * 4) return null;

  const startDate = new Date(referenceDate.getTime() + offsetMinutes * 60_000);
  // Bulatkan detik/milidetik agar rapi di tampilan jadwal dan kalender
  startDate.setSeconds(0, 0);

  const explicitDurationMinutes = parseExplicitDurationMinutes(text);
  const durationMinutes = explicitDurationMinutes ?? 60;
  const endDate = new Date(startDate.getTime() + durationMinutes * 60_000);

  const labelledTitle = extractExplicitLabelledTitle(text);
  let extractedTitle = labelledTitle;

  if (!extractedTitle) {
    extractedTitle = ScheduleReminderParser.stripReminderClause(text)
      .replace(RELATIVE_TIME_RE, " ")
      .replace(/\b(?:selama|durasi)\s+\S+(?:\s+\S+)?\s*(?:jam|menit|mnt)\b/gi, " ")
      .replace(
        /(?:jadwalkan|jadwakan|jadwalin|agendakan|agenda\s*kan|bikin(?:kan)?\s+jadwal|atur(?:kan)?(?:\s+aku)?\s+jadwal|buat(?:kan)?(?:\s+aku)?\s+jadwal|tambah\s+jadwal|bo+k+ing(?:\s*kan)?|boking|buking|reservasi|janji\s+temu)/gi,
        " "
      )
      .replace(/\b(?:meeting|rapat|agenda|jadwal)\b/gi, " ")
      .replace(/\b(?:dari\s+sekarang|sekarang|tolong|coba|aku|saya|ya|oke|ok|dong|ulang)\b/gi, " ")
      .replace(/[:\-\.?!]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    if (!extractedTitle || extractedTitle.length < 2) {
      extractedTitle = "Agenda Usaha";
    } else {
      extractedTitle = extractedTitle.charAt(0).toUpperCase() + extractedTitle.slice(1);
    }
  }

  return {
    startAt: startDate.toISOString(),
    endAt: endDate.toISOString(),
    extractedTitle,
    durationMinutes,
    hasExplicitDurationOrRange: explicitDurationMinutes !== null,
  };
}
