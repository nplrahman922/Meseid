/**
 * Utility parser untuk mengekstrak tanggal, jam mulai, dan jam selesai
 * dari pesan percakapan dalam bahasa Indonesia (mendukung zona waktu owner).
 */
import {
  getZonedDateParts,
  normalizeOwnerTimezone,
  zonedDateTimeToUtc,
} from "./schedule-timezone.util";
import { ScheduleReminderParser } from "./schedule-reminder.parser";
import {
  extractExplicitLabelledTitle,
  parseRelativeScheduleTime,
} from "./schedule-relative-time.parser";

export interface ParsedTimeRange {
  startAt: string; // ISO 8601
  endAt: string; // ISO 8601
  extractedTitle?: string;
  notes?: string;
}

const MONTH_NAMES: Record<string, number> = {
  januari: 0, jan: 0,
  februari: 1, feb: 1,
  maret: 2, mar: 2,
  april: 3, apr: 3,
  mei: 4,
  juni: 5, jun: 5,
  juli: 6, jul: 6,
  agustus: 7, agu: 7, ags: 7,
  september: 8, sep: 8,
  oktober: 9, okt: 9,
  november: 10, nov: 10,
  desember: 11, des: 11,
};

const DAY_OFFSETS: Record<string, number> = {
  minggu: 0, senin: 1, selasa: 2, rabu: 3, kamis: 4, jumat: 5, sabtu: 6,
};

export class ScheduleTimeParser {
  /**
   * Mengekstrak jam (HH:mm) dari teks, misalnya "jam 10", "14.30", "pukul 09:00", "06:00 AM".
   */
  static extractHourMinute(text: string): { hour: number; minute: number } | null {
    const keywordMatch = text.match(
      /(?:jam|pukul|pkl\.?)\s*(\d{1,2})(?:[:.](\d{2}))?\s*(pagi|siang|sore|malam|am|pm)?/i
    );
    const colonMatch = text.match(
      /\b(\d{1,2})[:.](\d{2})\s*(pagi|siang|sore|malam|am|pm)?\b/i
    );
    const amPmOnlyMatch = text.match(/\b(\d{1,2})\s*(am|pm)\b/i);

    let hour: number;
    let minute = 0;
    let period: string | undefined;

    if (keywordMatch) {
      hour = parseInt(keywordMatch[1]!, 10);
      minute = keywordMatch[2] ? parseInt(keywordMatch[2], 10) : 0;
      period = keywordMatch[3]?.toLowerCase();
    } else if (colonMatch) {
      hour = parseInt(colonMatch[1]!, 10);
      minute = parseInt(colonMatch[2]!, 10);
      period = colonMatch[3]?.toLowerCase();
    } else if (amPmOnlyMatch) {
      hour = parseInt(amPmOnlyMatch[1]!, 10);
      minute = 0;
      period = amPmOnlyMatch[2]?.toLowerCase();
    } else {
      return null;
    }

    if (!Number.isInteger(hour) || !Number.isInteger(minute)) return null;

    if ((period === "sore" || period === "malam" || period === "pm") && hour < 12) {
      hour += 12;
    }
    if (period === "siang" && hour >= 1 && hour <= 5) {
      hour += 12;
    }
    if (period === "am" && hour === 12) {
      hour = 0;
    }

    if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
    return { hour, minute };
  }

  /**
   * Mengekstrak target tanggal (Date) dari teks sesuai zona waktu owner (default Asia/Jakarta).
   */
  static parseDateTimeRange(
    text: string,
    referenceDate: Date = new Date(),
    timeZone?: string | null
  ): ParsedTimeRange | null {
    const time = this.extractHourMinute(text);
    if (!time) {
      return parseRelativeScheduleTime(text, referenceDate);
    }

    const tz = normalizeOwnerTimezone(timeZone);
    const zonedNow = getZonedDateParts(referenceDate, tz);

    let targetYear = zonedNow.year;
    let targetMonth = zonedNow.month;
    let targetDay = zonedNow.day;

    const lower = text.toLowerCase();
    let hasExplicitDay = false;

    if (lower.includes("besok")) {
      targetDay += 1;
      hasExplicitDay = true;
    } else if (lower.includes("lusa")) {
      targetDay += 2;
      hasExplicitDay = true;
    } else if (lower.includes("hari ini")) {
      hasExplicitDay = true;
    } else {
      for (const [dayName, dayIndex] of Object.entries(DAY_OFFSETS)) {
        if (new RegExp(`\\b${dayName}\\b`, "i").test(lower)) {
          let diff = dayIndex - zonedNow.dayOfWeek;
          if (diff <= 0) diff += 7;
          targetDay += diff;
          hasExplicitDay = true;
          break;
        }
      }

      const dateMatch = lower.match(/\b(\d{1,2})\s+([a-z]+)(?:\s+(\d{4}))?\b/);
      if (dateMatch && MONTH_NAMES[dateMatch[2]!] !== undefined) {
        targetDay = parseInt(dateMatch[1]!, 10);
        targetMonth = MONTH_NAMES[dateMatch[2]!]!;
        if (dateMatch[3]) {
          targetYear = parseInt(dateMatch[3]!, 10);
        } else {
          const candidateUtc = zonedDateTimeToUtc(targetYear, targetMonth, targetDay, 23, 59, tz);
          if (candidateUtc.getTime() < referenceDate.getTime() - 24 * 60 * 60 * 1000) {
            targetYear += 1;
          }
        }
        hasExplicitDay = true;
      }
    }

    let startDate = zonedDateTimeToUtc(targetYear, targetMonth, targetDay, time.hour, time.minute, tz);

    if (!hasExplicitDay && startDate.getTime() < referenceDate.getTime()) {
      startDate = zonedDateTimeToUtc(targetYear, targetMonth, targetDay + 1, time.hour, time.minute, tz);
    }

    // Default durasi agenda adalah 1 jam
    const endDate = new Date(startDate.getTime() + 60 * 60 * 1000);

    // Ekstraksi judul agenda (utamakan label judul eksplisit bila tersedia)
    const explicitLabel = extractExplicitLabelledTitle(text);
    let extractedTitle =
      explicitLabel ||
      ScheduleReminderParser.stripReminderClause(text)
        .replace(
          /(?:jadwalkan|jadwal|agendakan|bikin jadwal|atur jadwal|buat jadwal|tambah jadwal|bo+k+ing(?:\s*kan)?|boking|buking|reservasi|janji temu)/gi,
          " "
        )
        .replace(
          /\b\d{1,2}\s+(?:januari|jan|februari|feb|maret|mar|april|apr|mei|juni|jun|juli|jul|agustus|agu|ags|september|sep|oktober|okt|november|nov|desember|des)(?:\s+\d{4})?\b/gi,
          " "
        )
        .replace(/\b(?:minggu|senin|selasa|rabu|kamis|jumat|sabtu)\b/gi, " ")
        .replace(/\b(?:besok|lusa|hari ini|nanti|siang|pagi|sore|malam)\b/gi, " ")
        .replace(/(?:pukul|jam|pkl\.?)\s*\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm|wib|wita|wit)?/gi, " ")
        .replace(/\b\d{1,2}[:.]\d{2}\s*(?:am|pm|wib|wita|wit)?\b/gi, " ")
        .replace(/\b(?:dengan tujuan|tujuannya|tujuan|alasan)\s*[:\-]?/gi, " ")
        .replace(/\b(?:dengan|untuk|pada|di|oke|ok|tolong|coba|bisa|juga|kan|mau|aku|saya|kak|kakak|ya)\b/gi, " ")
        .replace(/[,:\-\.?!]+/g, " ")
        .replace(/\s+/g, " ")
        .trim();

    if (!extractedTitle || extractedTitle.length < 2) {
      extractedTitle = "Agenda Usaha";
    } else {
      extractedTitle = extractedTitle.charAt(0).toUpperCase() + extractedTitle.slice(1);
    }

    return {
      startAt: startDate.toISOString(),
      endAt: endDate.toISOString(),
      extractedTitle,
    };
  }
}
