import { Tx } from "../../../../db/client";
import { GoogleCalendarClient } from "../../../../adapters/google-calendar";
import { getDefaultBusinessHours, BusinessHoursData } from "../../jam-operasional/jam-operasional.types";
import { normalizeTimeTo24h, toMinutesOfDay } from "../../../chat/pipeline/operating-hours-time.util";
import {
  getTimezoneAbbr,
  getZonedDateParts,
  normalizeOwnerTimezone,
  zonedDateTimeToUtc,
} from "../../../chat/pipeline/schedule-timezone.util";
import type { AvailableSlotSuggestion } from "../jadwal.types";

const DAY_IDS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

function getWindowForDate(hours: BusinessHoursData, dateStr: string, dayId: string) {
  if (hours.is24Hours) return { openMin: 8 * 60, closeMin: 21 * 60 };
  const exception = hours.exceptions?.find((e) => e.date === dateStr);
  if (exception) {
    if (exception.isClosedAllDay) return null;
    const openNorm = normalizeTimeTo24h(exception.openTime) || "08:00";
    const closeNorm = normalizeTimeTo24h(exception.closeTime) || "20:00";
    return { openMin: toMinutesOfDay(openNorm), closeMin: toMinutesOfDay(closeNorm) };
  }
  const day = hours.weekly?.find((w) => w.id === dayId);
  if (!day || !day.isOpen) return null;
  const openNorm = normalizeTimeTo24h(day.openTime) || "08:00";
  const closeNorm = normalizeTimeTo24h(day.closeTime) || "20:00";
  return { openMin: toMinutesOfDay(openNorm), closeMin: toMinutesOfDay(closeNorm) };
}

/**
 * Mencari hingga `limit` slot kosong berdurasi `durationMinutes` berdasar jam operasional, jadwal DB, dan Google FreeBusy.
 */
export async function findAvailableSlotsAction(
  tx: Tx,
  ownerId: string,
  fromDate: Date,
  durationMinutes = 60,
  limit = 4,
  timeZoneInput?: string | null
): Promise<AvailableSlotSuggestion[]> {
  const ownerRows = await tx<{ timezone: string | null; business_hours: any }[]>`
    SELECT o.timezone, bc.business_hours
    FROM owners o
    LEFT JOIN bot_configs bc ON bc.owner_id = o.id
    WHERE o.id = ${ownerId}
    LIMIT 1;
  `;

  const tz = normalizeOwnerTimezone(timeZoneInput || ownerRows[0]?.timezone);
  const rawHours = ownerRows[0]?.business_hours;
  const hours: BusinessHoursData =
    rawHours && Array.isArray(rawHours.weekly) ? rawHours : getDefaultBusinessHours();

  const horizonEnd = new Date(fromDate.getTime() + 5 * 24 * 60 * 60 * 1000);
  const minWindowStart = new Date(Math.max(fromDate.getTime(), Date.now() + 30 * 60 * 1000));

  const localBusy = await tx<{ start_at: Date; end_at: Date }[]>`
    SELECT start_at, end_at
    FROM schedules
    WHERE owner_id = ${ownerId}
      AND status = 'confirmed'
      AND start_at < ${horizonEnd.toISOString()}::timestamptz
      AND end_at > ${minWindowStart.toISOString()}::timestamptz;
  `;

  const googleBusy = await GoogleCalendarClient.queryFreeBusy(
    tx,
    ownerId,
    minWindowStart.toISOString(),
    horizonEnd.toISOString()
  );

  const busyIntervals = [
    ...localBusy.map((b) => ({ s: new Date(b.start_at).getTime(), e: new Date(b.end_at).getTime() })),
    ...googleBusy.map((b) => ({ s: new Date(b.start).getTime(), e: new Date(b.end).getTime() })),
  ];

  const suggestions: AvailableSlotSuggestion[] = [];
  const abbr = getTimezoneAbbr(tz);
  const startParts = getZonedDateParts(minWindowStart, tz);

  for (let dayOffset = 0; dayOffset < 5 && suggestions.length < limit; dayOffset++) {
    const dayRefUtc = zonedDateTimeToUtc(
      startParts.year,
      startParts.month,
      startParts.day + dayOffset,
      12,
      0,
      tz
    );
    const dp = getZonedDateParts(dayRefUtc, tz);
    const dateStr = `${dp.year}-${String(dp.month + 1).padStart(2, "0")}-${String(dp.day).padStart(2, "0")}`;
    const window = getWindowForDate(hours, dateStr, DAY_IDS[dp.dayOfWeek] || "mon");
    if (!window) continue;

    for (let min = window.openMin; min + durationMinutes <= window.closeMin; min += 60) {
      const h = Math.floor(min / 60);
      const m = min % 60;
      const slotStart = zonedDateTimeToUtc(dp.year, dp.month, dp.day, h, m, tz);
      const slotEnd = new Date(slotStart.getTime() + durationMinutes * 60000);
      if (slotStart.getTime() < minWindowStart.getTime()) continue;

      const overlaps = busyIntervals.some(
        (b) => b.s < slotEnd.getTime() && b.e > slotStart.getTime()
      );
      if (overlaps) continue;

      const dateLabel = new Intl.DateTimeFormat("id-ID", {
        timeZone: tz,
        weekday: "long",
        day: "numeric",
        month: "short",
      }).format(slotStart);
      const timeLabel = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
      const endParts = getZonedDateParts(slotEnd, tz);
      const endLabel = `${String(endParts.hour).padStart(2, "0")}:${String(endParts.minute).padStart(2, "0")}`;

      suggestions.push({
        startAt: slotStart.toISOString(),
        endAt: slotEnd.toISOString(),
        label: `${dateLabel}, ${timeLabel} - ${endLabel} ${abbr}`,
      });
      if (suggestions.length >= limit) break;
    }
  }

  return suggestions;
}
