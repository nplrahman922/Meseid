/**
 * Utilitas zona waktu untuk penjadwalan berbasis IANA timezone (default Asia/Jakarta / WIB).
 */

const DEFAULT_TZ = "Asia/Jakarta";

export function normalizeOwnerTimezone(tz?: string | null): string {
  const raw = tz?.trim();
  if (!raw) return DEFAULT_TZ;
  const upper = raw.toUpperCase();
  if (upper === "WIB") return "Asia/Jakarta";
  if (upper === "WITA") return "Asia/Makassar";
  if (upper === "WIT") return "Asia/Jayapura";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: raw }).format(new Date());
    return raw;
  } catch {
    return DEFAULT_TZ;
  }
}

export function getTimezoneAbbr(tz?: string | null): string {
  const norm = normalizeOwnerTimezone(tz);
  if (norm === "Asia/Jakarta") return "WIB";
  if (norm === "Asia/Makassar") return "WITA";
  if (norm === "Asia/Jayapura") return "WIT";
  return norm;
}

/**
 * Menghitung offset menit zona waktu dibanding UTC pada tanggal referensi tertentu.
 */
export function getTimezoneOffsetMinutes(timeZone: string, refDate: Date): number {
  const norm = normalizeOwnerTimezone(timeZone);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: norm,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(refDate);

  const map: Record<string, number> = {};
  for (const p of parts) {
    if (p.type !== "literal") map[p.type] = parseInt(p.value, 10);
  }
  const asUtc = Date.UTC(
    map.year!,
    map.month! - 1,
    map.day!,
    map.hour!,
    map.minute!,
    map.second!
  );
  return Math.round((asUtc - refDate.getTime()) / 60000);
}

export function getZonedDateParts(date: Date, timeZone: string) {
  const offsetMin = getTimezoneOffsetMinutes(timeZone, date);
  const shifted = new Date(date.getTime() + offsetMin * 60000);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth(),
    day: shifted.getUTCDate(),
    dayOfWeek: shifted.getUTCDay(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
    offsetMin,
  };
}

export function zonedDateTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone: string
): Date {
  const approxUtc = new Date(Date.UTC(year, month, day, hour, minute, 0));
  const offsetMin = getTimezoneOffsetMinutes(timeZone, approxUtc);
  return new Date(Date.UTC(year, month, day, hour, minute, 0) - offsetMin * 60000);
}
