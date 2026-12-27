import { OperatingHoursEvaluator } from "../../chat/pipeline/operating-hours.evaluator";
import { isTimeWithinOperatingWindow } from "../../chat/pipeline/operating-hours-time.util";
import {
  getDefaultBusinessHours,
  type BusinessHoursData,
} from "../jam-operasional/jam-operasional.types";
import type { FollowupInterval } from "./followup.types";

const DAY_MS = 24 * 60 * 60 * 1000;

export function intervalToDelayMs(interval: FollowupInterval): number {
  if (interval === "now") return 30_000;
  if (interval === "3_days") return 3 * DAY_MS;
  if (interval === "1_week") return 7 * DAY_MS;
  return 30 * DAY_MS;
}

function parseBusinessHours(raw: unknown): BusinessHoursData {
  if (!raw) return getDefaultBusinessHours();
  if (typeof raw === "string") {
    try {
      return { ...getDefaultBusinessHours(), ...(JSON.parse(raw) || {}) };
    } catch {
      return getDefaultBusinessHours();
    }
  }
  if (typeof raw === "object") {
    return { ...getDefaultBusinessHours(), ...(raw as Partial<BusinessHoursData>) };
  }
  return getDefaultBusinessHours();
}

export function isTimestampWithinBusinessHours(
  date: Date,
  timeZone: string,
  rawBusinessHours: unknown
): boolean {
  const bh = parseBusinessHours(rawBusinessHours);
  if (bh.is_24_7) return true;

  const { dateStr, dayId, timeStr } = OperatingHoursEvaluator.getLocalTimeParts(date, timeZone);

  if (Array.isArray(bh.holidays) && bh.holidays.some((h) => h.date === dateStr)) {
    return false;
  }

  const dayCfg = Array.isArray(bh.schedule)
    ? bh.schedule.find((s) => s.day === dayId)
    : undefined;

  if (!dayCfg || !dayCfg.isOpen) return false;

  const open = OperatingHoursEvaluator.normalizeTime(dayCfg.open);
  const close = OperatingHoursEvaluator.normalizeTime(dayCfg.close);
  if (!open || !close) return true;

  return isTimeWithinOperatingWindow(timeStr, open, close);
}

/**
 * Menghitung jadwal kirim follow-up berdasarkan pilihan manual Owner (`3_days`, `1_week`, `1_month`, `now`).
 * Jika `respectOperatingHours = true` dan waktu target jatuh di luar jam buka / hari libur,
 * otomatis digeser maju per 30 menit hingga masuk jendela jam operasional terdekat (maks 7 hari).
 */
export function computeFollowupScheduledAt(params: {
  interval: FollowupInterval;
  now?: Date;
  timeZone?: string;
  businessHours?: unknown;
  respectOperatingHours?: boolean;
}): Date {
  const baseNow = params.now ? new Date(params.now.getTime()) : new Date();
  let candidate = new Date(baseNow.getTime() + intervalToDelayMs(params.interval));

  if (!params.respectOperatingHours) {
    return candidate;
  }

  const tz = params.timeZone || "Asia/Jakarta";
  const maxSteps = 7 * 48; // 7 hari dalam kelipatan 30 menit
  for (let step = 0; step < maxSteps; step++) {
    if (isTimestampWithinBusinessHours(candidate, tz, params.businessHours)) {
      return candidate;
    }
    candidate = new Date(candidate.getTime() + 30 * 60_000);
  }

  return new Date(baseNow.getTime() + intervalToDelayMs(params.interval));
}

/**
 * Jeda acak anti-spam WhatsApp antara 15–45 detik antar pengiriman outbound.
 */
export function computeAntiSpamJitterMs(minSec = 15, maxSec = 45): number {
  const span = Math.max(0, maxSec - minSec);
  return Math.round((minSec + Math.random() * span) * 1000);
}

export function generateFollowupShortCode(): string {
  const num = Math.floor(100 + Math.random() * 900);
  const suffix = String.fromCharCode(65 + Math.floor(Math.random() * 26));
  return `FU-${num}${suffix}`;
}
