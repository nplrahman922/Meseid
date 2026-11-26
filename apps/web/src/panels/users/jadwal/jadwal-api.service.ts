import type {
	ConfirmedEvent,
	OrderInquiry,
	GoogleCalendarState,
	GoogleCalendarOption,
} from './jadwal.types';

export interface ScheduleApiRecord {
	id: string;
	owner_id: string;
	google_event_id: string | null;
	title: string;
	start_at: string;
	end_at: string;
	status: string;
	source: string;
	reminder_minutes_override?: number[] | null;
	notify_on_start_override?: boolean | null;
}

export interface BookingApiRecord {
	id: string;
	owner_id: string;
	customer_name: string;
	customer_phone: string;
	service_name: string;
	requested_start_at: string;
	requested_end_at: string;
	status: 'pending' | 'approved' | 'rejected' | 'cancelled' | 'negotiating';
	schedule_id: string | null;
	notes: string | null;
	has_collision: boolean;
	created_at: string;
}

import {
	getTzShortLabel,
	toLocalDateKey,
	zonedInputToIso,
	formatIsoToZonedParts,
} from './jadwal-timezone.util';

export { getTzShortLabel, toLocalDateKey, zonedInputToIso, formatIsoToZonedParts };

export function mapScheduleToConfirmedEvent(
	item: ScheduleApiRecord,
	timeZone = 'Asia/Jakarta'
): ConfirmedEvent {
	const s = new Date(item.start_at);
	const e = new Date(item.end_at);
	const abbr = getTzShortLabel(timeZone);
	const dateText = s.toLocaleDateString('id-ID', {
		timeZone,
		weekday: 'short',
		day: 'numeric',
		month: 'short',
	});
	const sTime = s.toLocaleTimeString('id-ID', { timeZone, hour: '2-digit', minute: '2-digit' });
	const eTime = e.toLocaleTimeString('id-ID', { timeZone, hour: '2-digit', minute: '2-digit' });
	const sourceLabel = item.source === 'booking' ? 'Booking Pelanggan' : 'Kalender Usaha';

	return {
		id: item.id,
		title: item.title,
		dateText,
		dateKey: toLocalDateKey(item.start_at, timeZone),
		startAt: item.start_at,
		endAt: item.end_at,
		timeRange: `${sTime}–${eTime} ${abbr}`,
		note: `${dateText}, ${sTime}–${eTime} ${abbr} · ${sourceLabel}`,
		type: item.source === 'booking' ? 'order' : 'reminder',
		actionLabel: 'Detail ↗',
		googleEventId: item.google_event_id,
		source: item.source,
		status: item.status,
		reminderMinutesOverride: item.reminder_minutes_override ?? null,
		notifyOnStartOverride: item.notify_on_start_override ?? null,
	};
}

/**
 * Mengambil daftar jadwal yang terkonfirmasi.
 */
export async function fetchSchedules(
	timeMin?: string,
	timeMax?: string,
	timeZone = 'Asia/Jakarta'
): Promise<ConfirmedEvent[]> {
	const params = new URLSearchParams();
	if (timeMin) params.set('timeMin', timeMin);
	if (timeMax) params.set('timeMax', timeMax);

	const url = `/api/owner/jadwal/schedules${params.toString() ? '?' + params.toString() : ''}`;
	const res = await fetch(url, {
		method: 'GET',
		headers: { Accept: 'application/json' },
		credentials: 'include',
	});

	if (!res.ok) {
		const errJson = await res.json().catch(() => ({}));
		throw new Error(errJson.message || 'Gagal memuat jadwal.');
	}

	const json = await res.json();
	const rawList: ScheduleApiRecord[] = json.data ?? [];
	return rawList.map((item) => mapScheduleToConfirmedEvent(item, timeZone));
}

/**
 * Menambahkan jadwal baru secara manual dari dashboard.
 */
export async function createSchedule(payload: {
	title: string;
	start_at: string;
	end_at: string;
	description?: string;
	reminder_minutes_override?: number[] | null;
	notify_on_start_override?: boolean | null;
}): Promise<void> {
	const res = await fetch('/api/owner/jadwal/schedules', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		credentials: 'include',
		body: JSON.stringify({ ...payload, source: 'dashboard' }),
	});

	if (!res.ok) {
		const errJson = await res.json().catch(() => ({}));
		throw new Error(errJson.message || 'Gagal menambahkan jadwal.');
	}
}

/**
 * Menghapus/membatalkan jadwal.
 */
export async function deleteSchedule(id: string): Promise<void> {
	const res = await fetch(`/api/owner/jadwal/schedules/${id}`, {
		method: 'DELETE',
		headers: { Accept: 'application/json' },
		credentials: 'include',
	});

	if (!res.ok) {
		const errJson = await res.json().catch(() => ({}));
		throw new Error(errJson.message || 'Gagal menghapus jadwal.');
	}
}

/**
 * Mengambil daftar permintaan booking dari pelanggan.
 */
export async function fetchBookings(
	status?: string,
	timeZone = 'Asia/Jakarta'
): Promise<OrderInquiry[]> {
	const url = status ? `/api/owner/jadwal/bookings?status=${status}` : '/api/owner/jadwal/bookings';
	const res = await fetch(url, {
		method: 'GET',
		headers: { Accept: 'application/json' },
		credentials: 'include',
	});

	if (!res.ok) {
		const errJson = await res.json().catch(() => ({}));
		throw new Error(errJson.message || 'Gagal memuat permintaan booking.');
	}

	const json = await res.json();
	const rawList: BookingApiRecord[] = json.data ?? [];
	const abbr = getTzShortLabel(timeZone);

	return rawList.map((b) => {
		const s = new Date(b.requested_start_at);
		const e = new Date(b.requested_end_at);
		const slotDate = s.toLocaleDateString('id-ID', {
			timeZone,
			weekday: 'long',
			day: 'numeric',
			month: 'short',
			year: 'numeric',
		});
		const sTime = s.toLocaleTimeString('id-ID', { timeZone, hour: '2-digit', minute: '2-digit' });
		const eTime = e.toLocaleTimeString('id-ID', { timeZone, hour: '2-digit', minute: '2-digit' });
		const receivedAt = new Date(b.created_at).toLocaleTimeString('id-ID', {
			timeZone,
			hour: '2-digit',
			minute: '2-digit',
		});
		const isTelegram = /^\d{6,}$/.test(b.customer_phone) && !b.customer_phone.startsWith('62');

		return {
			id: b.id,
			customerName: b.customer_name,
			customerPhone: b.customer_phone,
			orderSummary: b.service_name,
			slotDate,
			slotTime: `${sTime}–${eTime} ${abbr}`,
			requestedStartAt: b.requested_start_at,
			requestedEndAt: b.requested_end_at,
			channel: isTelegram ? 'telegram' : 'whatsapp',
			receivedAt: `${receivedAt} ${abbr}`,
			hasCollision: Boolean(b.has_collision),
			collisionDetail: b.has_collision
				? `${slotDate} ${sTime}–${eTime} ${abbr} bertabrakan dengan agenda terkonfirmasi`
				: undefined,
			notes: b.notes,
			status: b.status,
		};
	});
}

/**
 * Menyetujui atau menolak booking pelanggan.
 */
export async function respondBooking(id: string, action: 'approve' | 'reject', notes?: string): Promise<void> {
	const res = await fetch(`/api/owner/jadwal/bookings/${id}/respond`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		credentials: 'include',
		body: JSON.stringify({ action, notes }),
	});

	if (!res.ok) {
		const errJson = await res.json().catch(() => ({}));
		throw new Error(errJson.message || 'Gagal merespons booking.');
	}
}

/**
 * Mengirim usulan waktu alternatif ke pelanggan dan menandai booking 'negotiating'.
 */
export async function proposeBookingTime(
	bookingId: string,
	payload: { proposedStartAt: string; proposedEndAt: string; note?: string }
): Promise<void> {
	const res = await fetch(`/api/owner/jadwal/bookings/${bookingId}/propose-time`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		credentials: 'include',
		body: JSON.stringify(payload),
	});

	if (!res.ok) {
		const errJson = await res.json().catch(() => ({}));
		throw new Error(errJson.message || 'Gagal mengirim usulan waktu ke pelanggan.');
	}
}

/**
 * Menghapus 1 item riwayat permohonan booking (selesai/lewat) dari antrean tanpa menghapus jadwal di kalender.
 */
export async function deleteBookingFromQueue(bookingId: string): Promise<void> {
	const res = await fetch(`/api/owner/jadwal/bookings/${bookingId}`, {
		method: 'DELETE',
		headers: { Accept: 'application/json' },
		credentials: 'include',
	});

	if (!res.ok) {
		const errJson = await res.json().catch(() => ({}));
		throw new Error(errJson.message || 'Gagal menghapus permohonan dari antrean.');
	}
}

/**
 * Membersihkan seluruh permohonan yang sudah selesai (disetujui/ditolak/batal) atau sudah lewat tanggalnya.
 */
export async function cleanupCompletedBookings(): Promise<{ deletedCount: number; message: string }> {
	const res = await fetch('/api/owner/jadwal/bookings/cleanup', {
		method: 'DELETE',
		headers: { Accept: 'application/json' },
		credentials: 'include',
	});

	const json = await res.json().catch(() => ({}));
	if (!res.ok) {
		throw new Error(json.message || 'Gagal membersihkan riwayat permohonan.');
	}
	return {
		deletedCount: Number(json?.data?.deletedCount ?? 0),
		message: json?.message || 'Riwayat permohonan selesai berhasil dibersihkan.',
	};
}

/**
 * Mengambil status koneksi Google Calendar.
 */
export async function fetchGoogleStatus(): Promise<GoogleCalendarState> {
	const res = await fetch('/api/owner/jadwal/google-status', {
		method: 'GET',
		headers: { Accept: 'application/json' },
		credentials: 'include',
	});

	if (!res.ok) {
		return {
			connected: false,
			calendarId: 'primary',
			accountEmail: null,
			timezone: 'Asia/Jakarta',
			scopes: [],
			hasCalendarScope: false,
			lastSyncedAt: null,
		};
	}

	const json = await res.json();
	return json.data ?? {
		connected: false,
		calendarId: 'primary',
		accountEmail: null,
		timezone: 'Asia/Jakarta',
		scopes: [],
		hasCalendarScope: false,
		lastSyncedAt: null,
	};
}

/**
 * Memulai sinkronisasi Google Calendar dua arah.
 */
export async function triggerGoogleSync(): Promise<string> {
	const res = await fetch('/api/owner/jadwal/sync-google', {
		method: 'POST',
		headers: { Accept: 'application/json' },
		credentials: 'include',
	});

	if (!res.ok) {
		const errJson = await res.json().catch(() => ({}));
		throw new Error(errJson.message || 'Gagal sinkronisasi Google Calendar.');
	}

	const json = await res.json();
	return json.message || 'Sinkronisasi selesai.';
}

/**
 * Memuat daftar kalender dari akun Google owner.
 */
export async function fetchGoogleCalendars(): Promise<GoogleCalendarOption[]> {
	const res = await fetch('/api/owner/jadwal/google-calendars', {
		method: 'GET',
		headers: { Accept: 'application/json' },
		credentials: 'include',
	});

	if (!res.ok) {
		const errJson = await res.json().catch(() => ({}));
		throw new Error(errJson.message || 'Gagal memuat daftar kalender Google.');
	}

	const json = await res.json();
	return json.data ?? [];
}

/**
 * Memilih kalender Google utama yang akan disinkronkan.
 */
export async function selectGoogleCalendar(calendarId: string): Promise<void> {
	const res = await fetch('/api/owner/jadwal/google-calendar', {
		method: 'PUT',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		credentials: 'include',
		body: JSON.stringify({ calendarId }),
	});

	if (!res.ok) {
		const errJson = await res.json().catch(() => ({}));
		throw new Error(errJson.message || 'Gagal mengganti kalender utama.');
	}
}

/**
 * Memutus koneksi Google Calendar owner.
 */
export async function disconnectGoogleCalendar(): Promise<void> {
	const res = await fetch('/api/owner/jadwal/google-disconnect', {
		method: 'DELETE',
		headers: { Accept: 'application/json' },
		credentials: 'include',
	});

	if (!res.ok) {
		const errJson = await res.json().catch(() => ({}));
		throw new Error(errJson.message || 'Gagal memutus koneksi Google.');
	}
}
