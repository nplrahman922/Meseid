import {
  getTimezoneAbbr,
  getTimezoneOffsetMinutes,
  normalizeOwnerTimezone,
} from '../../../modules/chat/pipeline/schedule-timezone.util';

function formatOffsetStr(offsetMinutes: number): string {
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMinutes);
  const hh = String(Math.floor(abs / 60)).padStart(2, '0');
  const mm = String(abs % 60).padStart(2, '0');
  return `${sign}${hh}:${mm}`;
}

/**
 * Menyusun tabel referensi kalender 14 hari ke depan pada zona waktu owner
 * agar LLM selalu akurat memetakan nama hari, tanggal relatif, & dialek tanpa salah hitung.
 */
export function buildUpcomingCalendarGuide(
  timeZone?: string | null,
  now: Date = new Date(),
  days = 14
): string {
  const tz = normalizeOwnerTimezone(timeZone);
  const tzAbbr = getTimezoneAbbr(tz);
  const offset = formatOffsetStr(getTimezoneOffsetMinutes(tz, now));
  const idDayFmt = new Intl.DateTimeFormat('id-ID', { timeZone: tz, weekday: 'long' });
  const enDayFmt = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short' });
  const dateFmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });

  const lines: string[] = [`KALENDER REFERENSI ${days} HARI KE DEPAN (${tzAbbr}, UTC${offset}):`];
  for (let i = 0; i < days; i++) {
    const target = new Date(now.getTime() + i * 86_400_000);
    const isoDate = dateFmt.format(target);
    const idDay = idDayFmt.format(target);
    const enDay = enDayFmt.format(target);
    const tag = i === 0 ? ' [Hari Ini / Today / 今日]' : i === 1 ? ' [Besok / Tomorrow / 明日 / 明天 / Sesuk / Enjing]' : i === 2 ? ' [Lusa]' : '';
    lines.push(`- ${isoDate} = ${idDay} (${enDay})${tag}`);
  }
  return lines.join('\n');
}
