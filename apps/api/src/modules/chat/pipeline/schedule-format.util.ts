/**
 * Utilitas pemformatan tanggal dan waktu dalam bahasa Indonesia
 * untuk kebutuhan penjadwalan dan integrasi kalender.
 */

import { getTimezoneAbbr, normalizeOwnerTimezone } from "./schedule-timezone.util";

export function formatIndoDateRange(
  startIso: string,
  endIso: string,
  timeZone?: string | null
): string {
  try {
    const tz = normalizeOwnerTimezone(timeZone);
    const abbr = getTimezoneAbbr(tz);
    const s = new Date(startIso);
    const e = new Date(endIso);
    const dateStr = s.toLocaleDateString("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: tz,
    });
    const sTime = s.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: tz });
    const eTime = e.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: tz });
    return `${dateStr}, ${sTime} - ${eTime} ${abbr}`;
  } catch {
    return `${startIso} s/d ${endIso}`;
  }
}
