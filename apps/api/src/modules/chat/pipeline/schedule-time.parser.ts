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
import {
  applyPeriodToHour,
  normalizeSpelledIndonesianHours,
  resolveTimeRangeOrDuration,
} from "./schedule-duration.parser";

export interface ParsedTimeRange {
  startAt: string; // ISO 8601
  endAt: string; // ISO 8601
  extractedTitle?: string;
  notes?: string;
  durationMinutes?: number;
  hasExplicitDurationOrRange?: boolean;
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
  static extractHourMinute(text: string): { hour: number; minute: number; period?: string } | null {
    const normalized = normalizeSpelledIndonesianHours(text);
    const keywordMatch = normalized.match(
      /(?:jam|pukul|pkl\.?)\s*(\d{1,2})(?:[:.](\d{2}))?\s*(pagi|siang|sore|malam|am|pm)?/i
    );
    const colonMatch = normalized.match(
      /\b(\d{1,2})[:.](\d{2})\s*(pagi|siang|sore|malam|am|pm)?\b/i
    );
    const amPmOnlyMatch = normalized.match(/\b(\d{1,2})\s*(am|pm)\b/i);
    const cjkClockMatch = normalized.match(
      /(上午|下午|晚上|早上)?\s*(\d{1,2})\s*(?:点|時(?!間)|시(?!간))\s*(\d{1,2})?/
    );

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
    } else if (cjkClockMatch) {
      hour = parseInt(cjkClockMatch[2]!, 10);
      minute = cjkClockMatch[3] ? parseInt(cjkClockMatch[3], 10) : 0;
      period = cjkClockMatch[1];
    } else {
      return null;
    }

    if (!Number.isInteger(hour) || !Number.isInteger(minute)) return null;
    hour = applyPeriodToHour(hour, period);

    if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
    return { hour, minute, period };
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

    const rangeOrDuration = resolveTimeRangeOrDuration(text, time);
    let effectiveStartHour = rangeOrDuration.adjustedStartHour ?? time.hour;
    let endHour = rangeOrDuration.explicitEnd?.hour;
    let endMinute = rangeOrDuration.explicitEnd?.minute;
    let endDayOffset = rangeOrDuration.explicitEnd?.dayOffset ?? 0;

    // Untuk konteks jam 1-6 tanpa keterangan pagi/am/dini hari yang jam dininya sudah terlewat hari ini,
    // interpretasikan sebagai siang/sore (13:00-18:00) jika masih di masa depan
    if (
      !time.period &&
      effectiveStartHour >= 1 &&
      effectiveStartHour <= 6 &&
      !/\b(?:pagi|subuh|dini\s*hari|am)\b/i.test(lower)
    ) {
      const candidateEarly = zonedDateTimeToUtc(targetYear, targetMonth, targetDay, effectiveStartHour, time.minute, tz);
      const candidateAfternoon = zonedDateTimeToUtc(targetYear, targetMonth, targetDay, effectiveStartHour + 12, time.minute, tz);
      if (candidateEarly.getTime() < referenceDate.getTime() && candidateAfternoon.getTime() >= referenceDate.getTime()) {
        effectiveStartHour += 12;
        if (endHour !== undefined && endHour < 12) {
          endHour += 12;
          if (endHour * 60 + (endMinute ?? 0) > effectiveStartHour * 60 + time.minute) {
            endDayOffset = 0;
          }
        }
      }
    }

    let effectiveDay = targetDay;
    let startDate = zonedDateTimeToUtc(targetYear, targetMonth, effectiveDay, effectiveStartHour, time.minute, tz);

    if (!hasExplicitDay && startDate.getTime() < referenceDate.getTime()) {
      effectiveDay += 1;
      startDate = zonedDateTimeToUtc(targetYear, targetMonth, effectiveDay, effectiveStartHour, time.minute, tz);
    }

    let endDate: Date;
    let hasExplicitDurationOrRange = false;
    if (endHour !== undefined && endMinute !== undefined) {
      endDate = zonedDateTimeToUtc(
        targetYear,
        targetMonth,
        effectiveDay + endDayOffset,
        endHour,
        endMinute,
        tz
      );
      hasExplicitDurationOrRange = true;
    } else if (rangeOrDuration.durationMinutes) {
      endDate = new Date(startDate.getTime() + rangeOrDuration.durationMinutes * 60 * 1000);
      hasExplicitDurationOrRange = true;
    } else {
      // Default durasi agenda adalah 1 jam jika tidak disebutkan eksplisit
      endDate = new Date(startDate.getTime() + 60 * 60 * 1000);
    }

    const durationMinutes = Math.max(1, Math.round((endDate.getTime() - startDate.getTime()) / 60000));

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
        .replace(/(?:sampai(?:\s+dengan)?|hingga|s\.?d\.?)?\s*(?:pukul|jam|pkl\.?)\s*(?:\d{1,2}|satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh|sebelas|dua belas)(?:[:.]\d{2})?\s*(?:am|pm|wib|wita|wit|pagi|siang|sore|malam)?/gi, " ")
        .replace(/\b\d{1,2}[:.]\d{2}\s*(?:am|pm|wib|wita|wit)?\b/gi, " ")
        .replace(/\b(?:selama\s+)?(?:\d+(?:[.,]\d+)?|setengah|sejam|satu|dua|tiga|empat|lima)\s*(?:jam|menit|mnt)\b/gi, " ")
        .replace(/\b(?:dengan tujuan|tujuannya|tujuan|alasan)\s*[:\-]?/gi, " ")
        .replace(/\b(?:dengan|untuk|pada|di|oke|ok|tolong|coba|bisa|juga|kan|mau|aku|saya|kak|kakak|ya|sampai|selama|bukan)\b/gi, " ")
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
      durationMinutes,
      hasExplicitDurationOrRange,
    };
  }
}
