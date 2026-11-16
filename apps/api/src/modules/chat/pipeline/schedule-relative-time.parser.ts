import { ScheduleReminderParser } from "./schedule-reminder.parser";

export interface RelativeParsedTimeRange {
  startAt: string;
  endAt: string;
  extractedTitle: string;
}

const RELATIVE_TIME_RE =
  /\b(?:(setengah)|(\d+(?:[.,]\d+)?))\s*(jam|menit)\s*(?:lagi|ke\s*depan|kedepan|mendatang|berikutnya)(?:\s+dari\s+sekarang)?\b/i;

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

  const isHalf = Boolean(match[1]);
  const rawQty = isHalf ? 0.5 : parseFloat((match[2] || "0").replace(",", "."));
  const unit = (match[3] || "").toLowerCase();

  if (!Number.isFinite(rawQty) || rawQty <= 0) return null;

  const offsetMinutes = unit === "jam" ? Math.round(rawQty * 60) : Math.round(rawQty);
  if (offsetMinutes < 1 || offsetMinutes > 10080 * 4) return null;

  const startDate = new Date(referenceDate.getTime() + offsetMinutes * 60_000);
  // Bulatkan detik/milidetik agar rapi di tampilan jadwal dan kalender
  startDate.setSeconds(0, 0);
  const endDate = new Date(startDate.getTime() + 60 * 60_000);

  const labelledTitle = extractExplicitLabelledTitle(text);
  let extractedTitle = labelledTitle;

  if (!extractedTitle) {
    extractedTitle = ScheduleReminderParser.stripReminderClause(text)
      .replace(RELATIVE_TIME_RE, " ")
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
  };
}
