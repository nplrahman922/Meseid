import { ScheduleReminderParser } from "./schedule-reminder.parser";

export interface ExtractedClockTime {
  hour: number;
  minute: number;
  period?: string;
}

export interface ParsedDurationAndRange {
  explicitEnd?: { hour: number; minute: number; dayOffset: number };
  adjustedStartHour?: number;
  durationMinutes?: number;
}

const INDONESIAN_HOUR_WORDS: Record<string, number> = {
  satu: 1,
  dua: 2,
  tiga: 3,
  empat: 4,
  lima: 5,
  enam: 6,
  tujuh: 7,
  delapan: 8,
  sembilan: 9,
  sepuluh: 10,
  sebelas: 11,
  "dua belas": 12,
};

const WORD_QUANTITIES: Record<string, number> = {
  ...INDONESIAN_HOUR_WORDS,
  sejam: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  half: 0.5,
  两: 2,
  二: 2,
  三: 3,
  四: 4,
  半: 0.5,
  два: 2,
  две: 2,
  три: 3,
  четыре: 4,
  dos: 2,
  tres: 3,
  deux: 2,
  trois: 3,
  zwei: 2,
  drei: 3,
  dois: 2,
  duas: 2,
  दो: 2,
  तीन: 3,
};

const RELATIVE_START_OFFSET_RE =
  /(?:\b(?:setengah|sejam|satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh|\d+(?:[.,]\d+)?)\s*(?:(?:jam|menit)\s+)?(?:lagi|ke\s*depan|kedepan|mendatang|berikutnya)(?:\s+dari\s+sekarang)?\b|\b\d+(?:[.,]\d+)?\s*(?:hours?|minutes?|mins?)\s*(?:later|from now)\b|(?:в\s+течение\s+)?через\s+\S+\s*(?:час[а-я]*|минут[а-я]*)|\d+\s*(?:小时|分钟?)\s*(?:后|之后)|\d+\s*(?:時間|分)\s*後|\d+\s*(?:시간|분)\s*(?:후|뒤)|(?:بعد|خلال)\s+\S+\s*(?:ساع[ةت]|دقائق|دقيقة)|\d+\s*(?:घंटे|मिनट)\s*(?:बाद)|en\s+\S+\s*(?:horas?|minutos?)|dans\s+\S+\s*(?:heures?|minutes?)|in\s+\S+\s*(?:Stunden?|Minuten?)|em\s+\S+\s*(?:horas?|minutos?))/gi;

const NEGATED_DURATION_RE =
  /\b(?:bukan|tidak|bukanlah|not|instead of)\s+(?:\d+(?:[.,]\d+)?|satu|dua|tiga|sejam|one|two)\s*(?:jam|menit|hours?|minutes?)\b/gi;

const HALF_HOUR_PHRASES_RE =
  /(?:setengah\s+jam|half\s+(?:an\s+)?hour|半个?小时|半時間|반\s*시간|نصف\s+ساعة|आधा\s+घंटा|media\s+hora|(?:une\s+)?demi[-\s]?heure|(?:eine\s+)?halbe\s+stunde|meia\s+hora|полчаса)/i;

const ONE_AND_HALF_HOUR_RE =
  /(?:satu\s+(?:setengah\s+jam|jam\s+setengah)|1[.,]5\s*(?:jam|hours?|hrs?|horas?|heures?|stunden?|часа?)|an?\s+hour\s+and\s+(?:a\s+)?half|1个半小时|1時間半|ساعة\s+ونصف|डेढ़\s+घंटा|hora\s+y\s+media|heure\s+et\s+demie|anderthalb\s+stunden|uma\s+hora\s+e\s+meia|полтора\s+часа)/i;

const HOUR_UNIT =
  "jam|hours?|hrs?|stunden?|std\\.?|horas?|heures?|часа?|часов|小时|個?小時|時間|시간|ساعات|ساعة|घंटे|घंटा";
const MINUTE_UNIT =
  "menit|mnt|minutes?|mins?|minuten?|minutos?|минут[аы]?|мин|分钟|分|분|دقائق|دقيقة|मिनट";

const CONNECTOR =
  ",?\\s*(?:sampai(?:\\s+dengan)?|hingga|s\\.?d\\.?|selesainya(?:\\s+berarti)?|berakhir(?:\\s+di|pada)?|to|until|till|hasta|jusqu['’]?à|\\ba\\b|à|bis|às|до|إلى|حتى|से|[-–—~〜]|到|至|から|부터)";

/**
 * Mengubah kata jam berbahasa Indonesia menjadi angka ("jam satu" -> "jam 1") agar parser seragam.
 */
export function normalizeSpelledIndonesianHours(text: string): string {
  const words = Object.keys(INDONESIAN_HOUR_WORDS)
    .sort((a, b) => b.length - a.length)
    .join("|");
  const re = new RegExp(`\\b(jam|pukul|pkl\\.?)\\s+(${words})\\b`, "gi");
  return text.replace(re, (_m, kw: string, w: string) => {
    const num = INDONESIAN_HOUR_WORDS[w.toLowerCase()];
    return num ? `${kw} ${num}` : _m;
  });
}

export function applyPeriodToHour(hour: number, period?: string): number {
  if (!period) return hour;
  const p = period.toLowerCase();
  if ((p === "sore" || p === "malam" || p === "pm" || p === "下午" || p === "晚上") && hour < 12) {
    return hour + 12;
  }
  if ((p === "siang" || p === "afternoon") && hour >= 1 && hour <= 5) {
    return hour + 12;
  }
  if (p === "am" && hour === 12) return 0;
  return hour;
}

/**
 * Mengekstrak rentang jam selesai atau durasi eksplisit lintas 12 bahasa,
 * dengan membersihkan klausa reminder & offset waktu mulai relatif terlebih dahulu.
 */
export function parseExplicitDurationMinutes(rawText: string): number | null {
  const withoutReminder = ScheduleReminderParser.stripReminderClause(rawText);
  const withoutRelative = withoutReminder.replace(RELATIVE_START_OFFSET_RE, " ");
  const cleaned = withoutRelative.replace(NEGATED_DURATION_RE, " ");

  if (ONE_AND_HALF_HOUR_RE.test(cleaned)) return 90;

  let totalMinutes = 0;

  // Dual Arabic hour special case ("ساعتين" / "ساعتان")
  if (/(?:ساعتين|ساعتان)/.test(cleaned)) {
    totalMinutes += 120;
  }

  // Range durasi ambigu seperti "2-3 jam" / "2-3 hours" -> alokasi batas atas agar kalender aman dari bentrok
  const rangeDurationRe = new RegExp(
    `(?:^|\\s)(\\d+)\\s*[-–—~]\\s*(\\d+)\\s*(?:${HOUR_UNIT})(?=\\s|$|[.,;!?])`,
    "i"
  );
  const rangeMatch = cleaned.match(rangeDurationRe);
  if (rangeMatch?.[2] && !new RegExp(`\\b(?:jam|pukul|pkl)\\s*${rangeMatch[1]}\\b`, "i").test(cleaned)) {
    const upperHours = parseInt(rangeMatch[2], 10);
    if (Number.isFinite(upperHours) && upperHours > 0 && upperHours <= 24) {
      return upperHours * 60;
    }
  }

  const numericHourRe = new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*(?:${HOUR_UNIT})`, "gi");
  let hm: RegExpExecArray | null;
  while ((hm = numericHourRe.exec(cleaned)) !== null) {
    const prefix = cleaned.slice(Math.max(0, hm.index - 8), hm.index);
    if (/(?:jam|pukul|pkl\.?)\s*$/i.test(prefix)) continue;
    const val = parseFloat(hm[1]!.replace(",", "."));
    if (Number.isFinite(val) && val > 0 && val <= 24) {
      totalMinutes += Math.round(val * 60);
    }
  }

  if (totalMinutes === 0) {
    const wordKeys = Object.keys(WORD_QUANTITIES)
      .sort((a, b) => b.length - a.length)
      .join("|");
    const wordHourRe = new RegExp(`(?:^|[\\s,(])(${wordKeys})\\s*(?:${HOUR_UNIT})`, "gi");
    let wm: RegExpExecArray | null;
    while ((wm = wordHourRe.exec(cleaned)) !== null) {
      const qty = WORD_QUANTITIES[wm[1]!.toLowerCase()];
      if (qty && qty > 0) totalMinutes += Math.round(qty * 60);
    }
    if (/\bsejam\b/i.test(cleaned) && totalMinutes === 0) {
      totalMinutes += 60;
    }
  }

  const minuteRe = new RegExp(`(\\d+)\\s*(?:${MINUTE_UNIT})`, "gi");
  let mm: RegExpExecArray | null;
  while ((mm = minuteRe.exec(cleaned)) !== null) {
    const val = parseInt(mm[1]!, 10);
    if (Number.isFinite(val) && val > 0 && val <= 1440) {
      totalMinutes += val;
    }
  }

  if (totalMinutes === 0 && HALF_HOUR_PHRASES_RE.test(cleaned)) {
    totalMinutes = 30;
  }

  if (totalMinutes < 5 || totalMinutes > 1440) return null;
  return totalMinutes;
}

/**
 * Mengekstrak jam selesai dari ekspresi rentang ("jam 2 siang sampai jam 4 siang", "13.35 - 15.35", "from 2 PM to 4 PM").
 */
export function resolveTimeRangeOrDuration(
  rawText: string,
  start: ExtractedClockTime
): ParsedDurationAndRange {
  const normalized = normalizeSpelledIndonesianHours(
    ScheduleReminderParser.stripReminderClause(rawText)
  );

  const rangePattern = new RegExp(
    `(?:(?:jam|pukul|pkl\\.?|selesai(?:nya)?|from|de|von|das|с|من)?\\s*)?(\\d{1,2})(?:[:.](\\d{2}))?\\s*(pagi|siang|sore|malam|am|pm|点|時(?!間)|시(?!간))?\\s*(?:${CONNECTOR})\\s*(?:(?:jam|pukul|pkl\\.?|selesai(?:nya)?|berarti|to|a|à|bis|às|до|إلى|तक)?\\s*)?(\\d{1,2})(?:[:.](\\d{2}))?(?!\\s*(?:${HOUR_UNIT}|${MINUTE_UNIT}))\\s*(pagi|siang|sore|malam|am|pm|点|時(?!間)|시(?!간))?`,
    "i"
  );

  const m = normalized.match(rangePattern);
  if (m) {
    const rawH1 = parseInt(m[1]!, 10);
    const rawMin1 = m[2] ? parseInt(m[2], 10) : 0;
    const p1 = m[3]?.toLowerCase() || start.period?.toLowerCase();
    const rawH2 = parseInt(m[4]!, 10);
    const rawMin2 = m[5] ? parseInt(m[5], 10) : 0;
    const p2 = m[6]?.toLowerCase() || p1;

    const hasClockSyntax = Boolean(m[2] || m[5] || p1 || p2 || /\b(?:jam|pukul|pkl)\b/i.test(m[0]));
    if (
      hasClockSyntax &&
      rawH1 >= 0 && rawH1 <= 23 && rawMin1 >= 0 && rawMin1 <= 59 &&
      rawH2 >= 0 && rawH2 <= 23 && rawMin2 >= 0 && rawMin2 <= 59
    ) {
      let startH = applyPeriodToHour(rawH1, p1 || p2);
      let endH = applyPeriodToHour(rawH2, p2);

      // Contoh "jam 11 sampai jam 1" -> 11:00 s.d. 13:00
      if (!m[6] && endH < startH && endH < 12 && startH >= 7 && startH <= 12) {
        endH += 12;
      }

      const startTotalMin = startH * 60 + rawMin1;
      const endTotalMin = endH * 60 + rawMin2;
      const dayOffset = endTotalMin <= startTotalMin ? 1 : 0;

      return {
        adjustedStartHour: startH !== start.hour ? startH : undefined,
        explicitEnd: { hour: endH, minute: rawMin2, dayOffset },
      };
    }
  }

  const durationMinutes = parseExplicitDurationMinutes(rawText);
  if (durationMinutes !== null) {
    return { durationMinutes };
  }

  return {};
}
