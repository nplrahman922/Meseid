export interface ScheduleRecurrenceGuardResult {
  blocked: boolean;
  reason?: "recurring_not_supported" | "extreme_multi_year_range";
  replyText?: string;
}

const RECURRING_REQUEST_RE =
  /\b(?:setiap\s+hari|tiap\s+hari|berulang\s+(?:harian|mingguan|bulanan)|rutin\s+(?:setiap|harian|mingguan)|every\s+day|daily\s+schedule)\b/i;

const MULTI_DAY_SPAN_RE =
  /\b(?:dari|mulai)\b[\s\S]{1,50}\b(?:sampai|sampain|hingga|s\/?d|until|through)\b[\s\S]{1,60}/i;

const FAR_FUTURE_YEAR_RE = /\b(20[3-9]\d|2[1-9]\d{2})\b/;

const DAY_DIFF_MS = 24 * 60 * 60 * 1000;

/**
 * Mencegah penjadwalan diam-diam hanya membuat 1 slot ketika pengguna meminta jadwal berulang
 * setiap hari atau rentang multi-hari/multi-tahun (mis. s/d 2126).
 */
export function inspectRecurringOrLongRangeSchedule(params: {
  userMessage: string;
  startAt?: string;
  endAt?: string;
  salutation?: string;
  isCustomerMode?: boolean;
}): ScheduleRecurrenceGuardResult {
  const msg = params.userMessage?.trim() || "";
  if (!msg) return { blocked: false };

  const currentYear = new Date().getUTCFullYear();
  const farYearMatch = msg.match(FAR_FUTURE_YEAR_RE);
  const mentionedFarYear = farYearMatch ? parseInt(farYearMatch[1]!, 10) : null;

  let durationDays = 0;
  if (params.startAt && params.endAt) {
    const startMs = new Date(params.startAt).getTime();
    const endMs = new Date(params.endAt).getTime();
    if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs > startMs) {
      durationDays = (endMs - startMs) / DAY_DIFF_MS;
    }
  }

  const hasRecurringPhrase = RECURRING_REQUEST_RE.test(msg);
  const hasLongYearRange = Boolean(
    mentionedFarYear && mentionedFarYear >= currentYear + 2 && MULTI_DAY_SPAN_RE.test(msg)
  );
  const hasMultiDayRange = durationDays > 1.5;

  if (!hasRecurringPhrase && !hasLongYearRange && !hasMultiDayRange) {
    return { blocked: false };
  }

  const who = params.salutation?.trim() || (params.isCustomerMode ? "Kak" : "Bos");
  const targetTerm = hasLongYearRange
    ? `rentang bertahun-tahun hingga ${mentionedFarYear}`
    : "jadwal berulang setiap hari / rentang multi-hari";

  if (params.isCustomerMode) {
    return {
      blocked: true,
      reason: hasLongYearRange ? "extreme_multi_year_range" : "recurring_not_supported",
      replyText:
        `Mohon maaf ${who}, sistem reservasi chat saat ini hanya mendukung pengajuan *1 janji temu spesifik per tanggal dan jam* (belum mendukung ${targetTerm}).\n\n` +
        `Jika berkenan, silakan ajukan 1 tanggal & jam tertentu terlebih dahulu (misal: *"Mau booking konsultasi besok jam 10.00"*). 🙏`,
    };
  }

  return {
    blocked: true,
    reason: hasLongYearRange ? "extreme_multi_year_range" : "recurring_not_supported",
    replyText:
      `⚠️ *Jadwal Berulang / Rentang Panjang Belum Tersedia Otomatis*\n\n` +
      `Mohon maaf ${who}, sistem penjadwalan via chat saat ini hanya menyimpan *1 agenda per tanggal dan jam spesifik* (belum mendukung ${targetTerm} secara otomatis).\n\n` +
      `Agar kalender tetap akurat, silakan kirimkan **1 tanggal & jam spesifik** (misal: *"Jadwalkan Rapat besok jam 10.00"*), atau gunakan fitur *Repeat* langsung di Google Calendar untuk pengulangan jangka panjang. 🙏`,
  };
}
