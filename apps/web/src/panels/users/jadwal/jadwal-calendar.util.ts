import type {
	CalendarFilterMode,
	ConfirmedEvent,
	OrderInquiry,
	UnifiedCalendarItem
} from './jadwal.types';
import { getTzShortLabel, toLocalDateKey } from './jadwal-api.service';

export const MONTH_NAMES_ID = [
	'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
	'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

export const DAY_HEADERS_MON_FIRST = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

export const DAY_FULL_SUN_FIRST = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

export interface CalendarGridCell {
	dateKey: string;
	dayNumber: number;
	inCurrentMonth: boolean;
	isToday: boolean;
	items: UnifiedCalendarItem[];
}

export function datePartsToKey(year: number, monthIndex0: number, day: number): string {
	return `${year}-${String(monthIndex0 + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function parseDateKey(dateKey: string): { year: number; monthIndex0: number; day: number } {
	const [y, m, d] = dateKey.split('-').map(Number);
	return { year: y, monthIndex0: (m || 1) - 1, day: d || 1 };
}

export function shiftDateKeyDays(dateKey: string, deltaDays: number): string {
	const { year, monthIndex0, day } = parseDateKey(dateKey);
	const dt = new Date(Date.UTC(year, monthIndex0, day + deltaDays));
	return datePartsToKey(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate());
}

export function shiftMonthKey(dateKey: string, deltaMonths: number): string {
	const { year, monthIndex0 } = parseDateKey(dateKey);
	const dt = new Date(Date.UTC(year, monthIndex0 + deltaMonths, 1));
	return datePartsToKey(dt.getUTCFullYear(), dt.getUTCMonth(), 1);
}

function formatZonedTime(iso: string, timeZone: string): string {
	return new Date(iso).toLocaleTimeString('id-ID', {
		timeZone,
		hour: '2-digit',
		minute: '2-digit',
		hour12: false
	});
}

export function buildUnifiedCalendarItems(
	events: ConfirmedEvent[],
	inquiries: OrderInquiry[],
	timeZone = 'Asia/Jakarta',
	filter: CalendarFilterMode = 'all'
): UnifiedCalendarItem[] {
	const abbr = getTzShortLabel(timeZone);
	const items: UnifiedCalendarItem[] = [];

	if (filter !== 'pending') {
		for (const ev of events) {
			const startTime = ev.startAt ? formatZonedTime(ev.startAt, timeZone) : '00:00';
			const endTime = ev.endAt ? formatZonedTime(ev.endAt, timeZone) : '';
			const isReminder = ev.type === 'reminder' || ev.source !== 'booking';
			items.push({
				id: `ev-${ev.id}`,
				dateKey: ev.dateKey,
				startTime,
				endTime,
				timeRange: ev.timeRange || (endTime ? `${startTime}–${endTime} ${abbr}` : `${startTime} ${abbr}`),
				title: ev.title,
				kind: 'confirmed',
				category: isReminder ? 'reminder' : 'order',
				sourceLabel: ev.googleEventId ? 'Google Calendar' : isReminder ? 'Pengingat Internal' : 'Terkonfirmasi',
				rawEvent: ev
			});
		}
	}

	if (filter !== 'confirmed') {
		for (const inq of inquiries) {
			if (inq.status !== 'pending' && inq.status !== 'negotiating') continue;
			const dateKey = toLocalDateKey(inq.requestedStartAt, timeZone);
			if (!dateKey) continue;
			const startTime = formatZonedTime(inq.requestedStartAt, timeZone);
			const endTime = inq.requestedEndAt ? formatZonedTime(inq.requestedEndAt, timeZone) : '';
			items.push({
				id: `inq-${inq.id}`,
				dateKey,
				startTime,
				endTime,
				timeRange: inq.slotTime || `${startTime}–${endTime} ${abbr}`,
				title: `[Menunggu] ${inq.customerName} · ${inq.orderSummary}`,
				kind: 'pending',
				category: 'pending',
				sourceLabel: inq.channel === 'telegram' ? 'Permohonan Telegram' : 'Permohonan WhatsApp',
				hasCollision: inq.hasCollision,
				rawInquiry: inq
			});
		}
	}

	return items.sort((a, b) => a.dateKey.localeCompare(b.dateKey) || a.startTime.localeCompare(b.startTime));
}

export function buildMonthGridCells(
	cursorDateKey: string,
	todayKey: string,
	items: UnifiedCalendarItem[]
): CalendarGridCell[] {
	const { year, monthIndex0 } = parseDateKey(cursorDateKey);
	const firstUtc = new Date(Date.UTC(year, monthIndex0, 1));
	const startOffset = (firstUtc.getUTCDay() + 6) % 7;
	const byDate = new Map<string, UnifiedCalendarItem[]>();
	for (const item of items) {
		const list = byDate.get(item.dateKey) || [];
		list.push(item);
		byDate.set(item.dateKey, list);
	}

	const cells: CalendarGridCell[] = [];
	for (let i = 0; i < 42; i++) {
		const dt = new Date(Date.UTC(year, monthIndex0, 1 - startOffset + i));
		const key = datePartsToKey(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate());
		cells.push({
			dateKey: key,
			dayNumber: dt.getUTCDate(),
			inCurrentMonth: dt.getUTCMonth() === monthIndex0 && dt.getUTCFullYear() === year,
			isToday: key === todayKey,
			items: byDate.get(key) || []
		});
	}
	return cells;
}

export function buildWeekGridCells(
	cursorDateKey: string,
	todayKey: string,
	items: UnifiedCalendarItem[]
): CalendarGridCell[] {
	const { year, monthIndex0, day } = parseDateKey(cursorDateKey);
	const dt = new Date(Date.UTC(year, monthIndex0, day));
	const dowMonFirst = (dt.getUTCDay() + 6) % 7;
	const byDate = new Map<string, UnifiedCalendarItem[]>();
	for (const item of items) {
		const list = byDate.get(item.dateKey) || [];
		list.push(item);
		byDate.set(item.dateKey, list);
	}

	const cells: CalendarGridCell[] = [];
	for (let i = 0; i < 7; i++) {
		const d = new Date(Date.UTC(year, monthIndex0, day - dowMonFirst + i));
		const key = datePartsToKey(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
		cells.push({
			dateKey: key,
			dayNumber: d.getUTCDate(),
			inCurrentMonth: d.getUTCMonth() === monthIndex0,
			isToday: key === todayKey,
			items: byDate.get(key) || []
		});
	}
	return cells;
}

export function formatMonthHeading(cursorDateKey: string): string {
	const { year, monthIndex0 } = parseDateKey(cursorDateKey);
	return `${MONTH_NAMES_ID[monthIndex0]} ${year}`;
}

export function formatWeekRangeHeading(cursorDateKey: string): string {
	const cells = buildWeekGridCells(cursorDateKey, '', []);
	const start = parseDateKey(cells[0].dateKey);
	const end = parseDateKey(cells[6].dateKey);
	if (start.monthIndex0 === end.monthIndex0 && start.year === end.year) {
		return `${start.day}–${end.day} ${MONTH_NAMES_ID[start.monthIndex0]} ${start.year}`;
	}
	return `${start.day} ${MONTH_NAMES_ID[start.monthIndex0].slice(0, 3)} – ${end.day} ${MONTH_NAMES_ID[end.monthIndex0].slice(0, 3)} ${end.year}`;
}

export function formatSelectedDateHeading(dateKey: string): string {
	const { year, monthIndex0, day } = parseDateKey(dateKey);
	const dow = new Date(Date.UTC(year, monthIndex0, day)).getUTCDay();
	return `${DAY_FULL_SUN_FIRST[dow]}, ${day} ${MONTH_NAMES_ID[monthIndex0].slice(0, 3)} ${year}`;
}
