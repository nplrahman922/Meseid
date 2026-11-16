import type { BusinessHoursData } from './jam-operasional.types';

function formatTzLabel(timezone?: string | null): string {
  if (timezone === 'Asia/Makassar' || timezone === 'WITA') return 'WITA';
  if (timezone === 'Asia/Jayapura' || timezone === 'WIT') return 'WIT';
  return 'WIB';
}

/**
 * Menghasilkan ringkasan teks jam operasional dari data DB untuk pratinjau Admin Toko.
 */
export function buildAdminPreviewHoursReply(
  businessHours?: BusinessHoursData | null,
  timezone?: string | null
): string {
  const tz = formatTzLabel(timezone);

  if (!businessHours || businessHours.is24Hours || !Array.isArray(businessHours.weekly) || businessHours.weekly.length === 0) {
    return 'Halo! Selamat datang di toko kami. Kami buka 24 jam nonstop setiap hari. Ada yang bisa kami bantu hari ini?';
  }

  const openDays = businessHours.weekly.filter((d) => d.isOpen);
  if (openDays.length === 0) {
    return 'Halo! Saat ini jadwal operasional reguler toko sedang tutup sementara.';
  }

  const first = openDays[0];
  const allSameHours = openDays.every(
    (d) => d.openTime === first.openTime && d.closeTime === first.closeTime
  );

  if (allSameHours) {
    const daySummary =
      openDays.length === 7
        ? 'setiap hari'
        : `${openDays[0].dayName}–${openDays[openDays.length - 1].dayName}`;
    return `Halo! Selamat datang di toko kami. Kami buka ${daySummary} pukul ${first.openTime}–${first.closeTime} ${tz}. Ada yang bisa kami bantu hari ini?`;
  }

  const detail = openDays.map((d) => `${d.dayName} ${d.openTime}–${d.closeTime}`).join(', ');
  return `Halo! Selamat datang di toko kami. Jam buka kami (${tz}): ${detail}. Ada yang bisa kami bantu hari ini?`;
}
