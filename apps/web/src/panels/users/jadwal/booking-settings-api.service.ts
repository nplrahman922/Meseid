import type { BookingSettingsState } from './jadwal.types';

export const DEFAULT_BOOKING_SETTINGS: BookingSettingsState = {
	enabled: false,
	notify_owner: true,
	notify_channel: 'auto',
	notify_customer_on_decision: true,
	custom_recipient: null,
};

/**
 * Mengambil pengaturan saklar booking jadwal tamu & notifikasi owner.
 */
export async function fetchBookingSettings(): Promise<BookingSettingsState> {
	const res = await fetch('/api/owner/jadwal/booking-settings', {
		method: 'GET',
		headers: { Accept: 'application/json' },
		credentials: 'include',
	});

	if (!res.ok) {
		const errJson = await res.json().catch(() => ({}));
		throw new Error(errJson.message || 'Gagal memuat pengaturan booking jadwal.');
	}

	const json = await res.json();
	return json.data ?? { ...DEFAULT_BOOKING_SETTINGS };
}

/**
 * Menyimpan perubahan saklar booking jadwal tamu & notifikasi owner.
 */
export async function updateBookingSettings(
	payload: Partial<BookingSettingsState>
): Promise<BookingSettingsState> {
	const res = await fetch('/api/owner/jadwal/booking-settings', {
		method: 'PUT',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		credentials: 'include',
		body: JSON.stringify(payload),
	});

	if (!res.ok) {
		const errJson = await res.json().catch(() => ({}));
		throw new Error(errJson.message || 'Gagal menyimpan pengaturan booking jadwal.');
	}

	const json = await res.json();
	return json.data ?? { ...DEFAULT_BOOKING_SETTINGS };
}
