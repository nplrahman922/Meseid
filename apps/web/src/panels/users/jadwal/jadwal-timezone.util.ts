/**
 * Utilitas konversi zona waktu untuk UI Jadwal & Google Calendar.
 */

export function getTzShortLabel(timeZone?: string): string {
	const tz = (timeZone || 'Asia/Jakarta').trim();
	if (tz === 'Asia/Jakarta' || tz === 'WIB') return 'WIB';
	if (tz === 'Asia/Makassar' || tz === 'WITA') return 'WITA';
	if (tz === 'Asia/Jayapura' || tz === 'WIT') return 'WIT';
	return tz;
}

export function toLocalDateKey(isoStr: string, timeZone?: string): string {
	const d = new Date(isoStr);
	if (Number.isNaN(d.getTime())) return '';
	try {
		const parts = new Intl.DateTimeFormat('en-CA', {
			timeZone: timeZone || 'Asia/Jakarta',
			year: 'numeric',
			month: '2-digit',
			day: '2-digit',
		}).formatToParts(d);
		const map: Record<string, string> = {};
		for (const p of parts) {
			if (p.type !== 'literal') map[p.type] = p.value;
		}
		return `${map.year}-${map.month}-${map.day}`;
	} catch {
		const y = d.getFullYear();
		const m = String(d.getMonth() + 1).padStart(2, '0');
		const day = String(d.getDate()).padStart(2, '0');
		return `${y}-${m}-${day}`;
	}
}

function getTzOffsetMs(refMs: number, timeZone: string): number {
	const parts = new Intl.DateTimeFormat('en-US', {
		timeZone,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
		hour: '2-digit',
		minute: '2-digit',
		second: '2-digit',
		hourCycle: 'h23',
	}).formatToParts(new Date(refMs));
	const map: Record<string, number> = {};
	for (const p of parts) {
		if (p.type !== 'literal') map[p.type] = parseInt(p.value, 10);
	}
	const asUtc = Date.UTC(
		map.year,
		map.month - 1,
		map.day,
		map.hour,
		map.minute,
		map.second
	);
	return asUtc - refMs;
}

/**
 * Mengonversi tanggal (YYYY-MM-DD) dan jam (HH:mm) pada zona waktu owner menjadi ISO-8601 UTC.
 */
export function zonedInputToIso(
	dateStr: string,
	timeStr: string,
	timeZone = 'Asia/Jakarta'
): string {
	const [y, m, d] = dateStr.split('-').map(Number);
	const [hh, mm] = timeStr.split(':').map(Number);
	if (!y || !m || !d || Number.isNaN(hh) || Number.isNaN(mm)) {
		return new Date(`${dateStr}T${timeStr}:00`).toISOString();
	}
	const targetAsUtc = Date.UTC(y, m - 1, d, hh, mm, 0);
	try {
		const offset1 = getTzOffsetMs(targetAsUtc, timeZone || 'Asia/Jakarta');
		const guess = targetAsUtc - offset1;
		const offset2 = getTzOffsetMs(guess, timeZone || 'Asia/Jakarta');
		return new Date(targetAsUtc - offset2).toISOString();
	} catch {
		return new Date(`${dateStr}T${timeStr}:00`).toISOString();
	}
}

/**
 * Mengurai timestamp ISO menjadi YYYY-MM-DD dan HH:mm dalam zona waktu owner.
 */
export function formatIsoToZonedParts(
	isoStr: string,
	timeZone = 'Asia/Jakarta'
): { dateStr: string; timeStr: string } | null {
	const d = new Date(isoStr);
	if (Number.isNaN(d.getTime())) return null;
	try {
		const parts = new Intl.DateTimeFormat('en-CA', {
			timeZone: timeZone || 'Asia/Jakarta',
			year: 'numeric',
			month: '2-digit',
			day: '2-digit',
			hour: '2-digit',
			minute: '2-digit',
			hourCycle: 'h23',
		}).formatToParts(d);
		const map: Record<string, string> = {};
		for (const p of parts) {
			if (p.type !== 'literal') map[p.type] = p.value;
		}
		return {
			dateStr: `${map.year}-${map.month}-${map.day}`,
			timeStr: `${map.hour}:${map.minute}`,
		};
	} catch {
		return null;
	}
}
