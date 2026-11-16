/**
 * Utilitas murni parsing, validasi format 24 jam, dan evaluasi rentang jam operasional.
 */

export function normalizeTimeTo24h(timeStr?: string | null): string | null {
  if (!timeStr) return null;
  const trimmed = String(timeStr).trim();
  const match = trimmed.match(/(\d{1,2})[.:](\d{2})(?:\s*(AM|PM))?/i);
  if (!match) return null;

  let hour = Number(match[1]);
  const minute = Number(match[2]);
  const meridiem = match[3]?.toUpperCase();

  if (!Number.isInteger(hour) || !Number.isInteger(minute) || minute < 0 || minute > 59) {
    return null;
  }

  if (meridiem === "PM" && hour >= 1 && hour <= 11) {
    hour += 12;
  } else if (meridiem === "AM" && hour === 12) {
    hour = 0;
  }

  if (hour < 0 || hour > 23) {
    return null;
  }

  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

export function toMinutesOfDay(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(":");
  return Number(hStr) * 60 + Number(mStr);
}

/**
 * Mengecek apakah currentHHmm berada di dalam jendela [openHHmm, closeHHmm].
 * Mendukung rentang normal (08:00 - 10:00) maupun lintas tengah malam (20:00 - 10:00).
 */
export function isTimeWithinOperatingWindow(
  currentHHmm: string,
  openHHmm: string,
  closeHHmm: string
): boolean {
  const cur = toMinutesOfDay(currentHHmm);
  const open = toMinutesOfDay(openHHmm);
  const close = toMinutesOfDay(closeHHmm);

  if (open === close) return true;
  if (open < close) {
    return cur >= open && cur <= close;
  }
  return cur >= open || cur <= close;
}
