import type { BusinessHoursData } from "../../owner/jam-operasional/jam-operasional.types";
import { normalizeTimeTo24h } from "./operating-hours-time.util";
import { getTimezoneAbbr, normalizeOwnerTimezone } from "./schedule-timezone.util";

function parseBusinessHoursRaw(rawHours: any): Partial<BusinessHoursData> | null {
  if (!rawHours) return null;
  if (typeof rawHours === "string") {
    try {
      return JSON.parse(rawHours);
    } catch {
      return null;
    }
  }
  return typeof rawHours === "object" ? rawHours : null;
}

/**
 * Memformat bot_configs.business_hours menjadi blok konteks resmi untuk system prompt AI.
 */
export function formatBusinessHoursForPrompt(
  rawHours: any,
  ownerTimezone?: string | null
): string {
  const tzIana = normalizeOwnerTimezone(ownerTimezone);
  const tzAbbr = getTimezoneAbbr(tzIana);
  const parsed = parseBusinessHoursRaw(rawHours);

  const is24Hours =
    !parsed ||
    parsed.is24Hours === true ||
    !Array.isArray(parsed.weekly) ||
    parsed.weekly.length === 0;

  if (is24Hours) {
    return [
      `JAM OPERASIONAL RESMI TOKO (Prioritas Mutlak Meng-override KB):`,
      `- Status Operasional: BUKA 24 JAM NONSTOP (24/7) setiap hari.`,
      `- Zona Waktu Resmi: ${tzAbbr} (${tzIana}).`,
      `- ATURAN WAJIB: Jika ditanya jam buka/operasional toko, jawab bahwa toko BUKA 24 JAM NONSTOP setiap hari. Abaikan entri jam buka lain di Knowledge Base jika berbeda.`,
    ].join("\n");
  }

  const weeklyLines = (parsed.weekly || []).map((day) => {
    const label = day.dayName || day.id;
    if (!day.isOpen) {
      return `  • ${label}: Tutup`;
    }
    const open = normalizeTimeTo24h(day.openTime) || day.openTime;
    const close = normalizeTimeTo24h(day.closeTime) || day.closeTime;
    return `  • ${label}: Buka pukul ${open} - ${close} ${tzAbbr}`;
  });

  const exceptionLines = Array.isArray(parsed.exceptions)
    ? parsed.exceptions.slice(0, 10).map((exc) => {
        const dateLabel = exc.dateLabel || exc.date;
        if (exc.isClosedAllDay) {
          return `  • ${dateLabel}: Tutup sepanjang hari (${exc.reason || "Libur khusus"})`;
        }
        const open = normalizeTimeTo24h(exc.openTime) || exc.openTime || "-";
        const close = normalizeTimeTo24h(exc.closeTime) || exc.closeTime || "-";
        return `  • ${dateLabel}: Buka khusus ${open} - ${close} ${tzAbbr} (${exc.reason || "Jadwal khusus"})`;
      })
    : [];

  const parts = [
    `JAM OPERASIONAL RESMI TOKO (Prioritas Mutlak Meng-override KB):`,
    `- Status Mode: Jadwal Operasional Khusus (Zona Waktu: ${tzAbbr} / ${tzIana}).`,
    `- Jadwal Mingguan Resmi:\n${weeklyLines.join("\n")}`,
  ];

  if (exceptionLines.length > 0) {
    parts.push(`- Pengecualian / Hari Khusus:\n${exceptionLines.join("\n")}`);
  }

  parts.push(
    `- ATURAN WAJIB: Gunakan HANYA jadwal di atas saat menjawab pertanyaan jam buka/tutup toko (gunakan format jam akurat ${tzAbbr}, jangan ubah menjadi 08.00 malam atau jadwal default/KB lama).`
  );

  return parts.join("\n");
}
