import { OperatingHoursEvaluator } from "../../../chat/pipeline/operating-hours.evaluator";

const SHORT_MONTHS_ID = [
  "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
  "Jul", "Agu", "Sep", "Okt", "Nov", "Des",
];

const WEEKDAY_CODES_MON_FIRST = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

export interface BerandaDateWindow {
  timezone: string;
  monthStart: string;
  todayDate: string;
  monthLabel: string;
  weekStart: string;
  weekEnd: string;
  weekLabel: string;
  weekDays: Array<{ date: string; dayCode: string }>;
}

function addDaysYmd(ymd: string, offsetDays: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d! + offsetDays));
  return dt.toISOString().slice(0, 10);
}

function formatDayMonthRange(startYmd: string, endYmd: string): string {
  const [sy, sm, sd] = startYmd.split("-").map(Number);
  const [ey, em, ed] = endYmd.split("-").map(Number);
  const sMon = SHORT_MONTHS_ID[(sm || 1) - 1] || "";
  const eMon = SHORT_MONTHS_ID[(em || 1) - 1] || "";
  if (sy === ey && sm === em) {
    return `${sd}–${ed} ${eMon} ${ey}`;
  }
  return `${sd} ${sMon}–${ed} ${eMon} ${ey}`;
}

/**
 * Menghitung jendela tanggal bulan berjalan & 7 hari (Sen–Min) sesuai zona waktu owner.
 */
export function buildBerandaDateWindow(timezone: string, now: Date = new Date()): BerandaDateWindow {
  const tz = timezone?.trim() || "Asia/Jakarta";
  const local = OperatingHoursEvaluator.getLocalTimeParts(now, tz);
  const todayDate = local.dateStr;
  const monthStart = `${todayDate.slice(0, 7)}-01`;

  const dayToMondayOffset: Record<string, number> = {
    mon: 0,
    tue: -1,
    wed: -2,
    thu: -3,
    fri: -4,
    sat: -5,
    sun: -6,
  };
  const offset = dayToMondayOffset[local.dayId] ?? 0;
  const weekStart = addDaysYmd(todayDate, offset);
  const weekEnd = addDaysYmd(weekStart, 6);

  const weekDays = WEEKDAY_CODES_MON_FIRST.map((dayCode, idx) => ({
    date: addDaysYmd(weekStart, idx),
    dayCode,
  }));

  return {
    timezone: tz,
    monthStart,
    todayDate,
    monthLabel: formatDayMonthRange(monthStart, todayDate),
    weekStart,
    weekEnd,
    weekLabel: formatDayMonthRange(weekStart, weekEnd),
    weekDays,
  };
}
