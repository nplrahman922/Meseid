import type { Tx } from "../../../../db/client";
import { OperatingHoursEvaluator } from "../../../chat/pipeline/operating-hours.evaluator";
import { isTimeWithinOperatingWindow } from "../../../chat/pipeline/operating-hours-time.util";
import { normalizeCustomerBookingConfig } from "../../jadwal/actions/get-booking-settings.action";
import type { BerandaSummaryData } from "../beranda.types";
import { buildBerandaDateWindow } from "../helpers/beranda-date-window.helper";
import { aggregateBerandaFinance } from "../helpers/beranda-finance-aggregator.helper";
import { fetchBerandaRecentActivities } from "../helpers/beranda-activity-feed.helper";

function resolveStoreStatusSnapshot(
  rawHoursInput: any,
  timezone: string,
  now: Date
): { isOpen: boolean; hoursLabel: string } {
  let rawHours = rawHoursInput;
  if (typeof rawHours === "string") {
    try {
      rawHours = JSON.parse(rawHours);
    } catch {
      rawHours = null;
    }
  }
  if (!rawHours || typeof rawHours !== "object" || rawHours.is24Hours === true || !Array.isArray(rawHours.weekly)) {
    return { isOpen: true, hoursLabel: "Buka 24 Jam" };
  }

  const { dateStr, dayId, timeStr } = OperatingHoursEvaluator.getLocalTimeParts(now, timezone);
  const matchingException = (rawHours.exceptions || []).find((e: any) => e.date === dateStr);
  if (matchingException) {
    if (matchingException.isClosedAllDay) {
      return { isOpen: false, hoursLabel: matchingException.reason || "Tutup (Pengecualian)" };
    }
    const openN = OperatingHoursEvaluator.normalizeTime(matchingException.openTime);
    const closeN = OperatingHoursEvaluator.normalizeTime(matchingException.closeTime);
    if (openN && closeN) {
      const openNow = isTimeWithinOperatingWindow(timeStr, openN, closeN);
      return {
        isOpen: openNow,
        hoursLabel: `${openNow ? "Buka" : "Tutup"} (${openN}–${closeN})`,
      };
    }
  }

  const dayCfg = rawHours.weekly.find((d: any) => d.id === dayId);
  if (!dayCfg || !dayCfg.isOpen) {
    return {
      isOpen: false,
      hoursLabel: `${dayCfg?.dayName || "Hari ini"} · Tutup`,
    };
  }
  const openN = OperatingHoursEvaluator.normalizeTime(dayCfg.openTime) || "08:00";
  const closeN = OperatingHoursEvaluator.normalizeTime(dayCfg.closeTime) || "20:00";
  const openNow = isTimeWithinOperatingWindow(timeStr, openN, closeN);
  return {
    isOpen: openNow,
    hoursLabel: `${dayCfg.dayName || ""} · ${openNow ? "Buka" : "Tutup"} (${openN}–${closeN})`.trim(),
  };
}

/**
 * Mengambil seluruh data ringkasan Beranda owner dalam satu transaksi RLS-compliant.
 */
export async function getBerandaSummaryAction(
  tx: Tx,
  ownerId: string,
  now: Date = new Date()
): Promise<BerandaSummaryData> {
  const [ownerRows, botRows] = await Promise.all([
    tx<{ timezone: string | null }[]>`
      SELECT timezone FROM owners WHERE id = ${ownerId}::uuid LIMIT 1;
    `,
    tx<{ business_hours: any; auto_reply_enabled: boolean | null; customer_booking_config: any }[]>`
      SELECT business_hours, auto_reply_enabled, customer_booking_config
      FROM bot_configs
      WHERE owner_id = ${ownerId}::uuid
      LIMIT 1;
    `,
  ]);

  const timezone = ownerRows[0]?.timezone || "Asia/Jakarta";
  const win = buildBerandaDateWindow(timezone, now);
  const botCfg = botRows[0];
  const bookingCfg = normalizeCustomerBookingConfig(botCfg?.customer_booking_config);
  const storeSnapshot = resolveStoreStatusSnapshot(botCfg?.business_hours, timezone, now);

  const [finance, msgCounts, actionCounts, recentActivities] = await Promise.all([
    aggregateBerandaFinance(tx, ownerId, win),
    tx<{ wa_count: number; tg_count: number }[]>`
      SELECT
        COUNT(*) FILTER (WHERE channel = 'whatsapp')::int AS wa_count,
        COUNT(*) FILTER (WHERE channel = 'telegram')::int AS tg_count
      FROM conversation_messages
      WHERE owner_id = ${ownerId}::uuid
        AND (created_at AT TIME ZONE ${timezone})::date = ${win.todayDate}::date;
    `,
    Promise.all([
      tx<{ cnt: number }[]>`
        SELECT COUNT(*)::int AS cnt
        FROM bookings
        WHERE owner_id = ${ownerId}::uuid AND status = 'pending';
      `,
      tx<{ cnt: number }[]>`
        SELECT COUNT(*)::int AS cnt
        FROM unanswered_questions
        WHERE owner_id = ${ownerId}::uuid AND resolved = false;
      `,
      tx<{ cnt: number }[]>`
        SELECT COUNT(*)::int AS cnt
        FROM moderation_violation_logs
        WHERE owner_id = ${ownerId}::uuid
          AND (created_at AT TIME ZONE ${timezone})::date = ${win.todayDate}::date;
      `,
    ]),
    fetchBerandaRecentActivities(tx, ownerId, 6),
  ]);

  const waCount = Number(msgCounts[0]?.wa_count ?? 0);
  const tgCount = Number(msgCounts[0]?.tg_count ?? 0);

  return {
    timezone,
    period: {
      monthStart: win.monthStart,
      todayDate: win.todayDate,
      monthLabel: win.monthLabel,
      weekStart: win.weekStart,
      weekEnd: win.weekEnd,
      weekLabel: win.weekLabel,
    },
    metrics: {
      transactionsCount: finance.transactionsCount,
      transactionsVerified: finance.transactionsVerified,
      cashBalance: finance.cashBalance,
      monthNetCashFlow: finance.monthNetCashFlow,
      messagesTodayCount: waCount + tgCount,
      whatsappTodayCount: waCount,
      telegramTodayCount: tgCount,
    },
    weeklyFinance: {
      periodLabel: `${win.weekLabel} · 7 hari penuh`,
      surplus: finance.weeklySurplus,
      totalIncome: finance.weeklyIncome,
      totalExpense: finance.weeklyExpense,
      days: finance.weeklyDays,
    },
    storeStatus: {
      isOpen: storeSnapshot.isOpen,
      autoReplyEnabled: botCfg?.auto_reply_enabled !== false,
      customerBookingEnabled: bookingCfg.enabled,
      hoursLabel: storeSnapshot.hoursLabel,
    },
    actionQueue: {
      pendingBookingsCount: Number(actionCounts[0][0]?.cnt ?? 0),
      collisionBookingsCount: 0,
      unresolvedKbCount: Number(actionCounts[1][0]?.cnt ?? 0),
      todayModerationCount: Number(actionCounts[2][0]?.cnt ?? 0),
    },
    recentActivities,
  };
}
