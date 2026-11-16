import type { ReminderSettingsState } from './jadwal.types';

export const DEFAULT_REMINDER_SETTINGS: ReminderSettingsState = {
	enabled: true,
	lead_minutes: [10],
	notify_on_start: true,
	preferred_channel: 'auto',
	custom_recipient: null,
};

/**
 * Mengambil konfigurasi default global pengingat jadwal milik Owner.
 */
export async function fetchReminderSettings(): Promise<ReminderSettingsState> {
	const res = await fetch('/api/owner/jadwal/reminder-settings', {
		method: 'GET',
		headers: { Accept: 'application/json' },
		credentials: 'include',
	});

	if (!res.ok) {
		const errJson = await res.json().catch(() => ({}));
		throw new Error(errJson.message || 'Gagal memuat pengaturan pengingat.');
	}

	const json = await res.json();
	return json.data ?? { ...DEFAULT_REMINDER_SETTINGS };
}

/**
 * Memperbarui konfigurasi default global pengingat jadwal milik Owner.
 */
export async function updateReminderSettings(
	payload: Partial<ReminderSettingsState>
): Promise<ReminderSettingsState> {
	const res = await fetch('/api/owner/jadwal/reminder-settings', {
		method: 'PUT',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		credentials: 'include',
		body: JSON.stringify(payload),
	});

	if (!res.ok) {
		const errJson = await res.json().catch(() => ({}));
		throw new Error(errJson.message || 'Gagal menyimpan pengaturan pengingat.');
	}

	const json = await res.json();
	return json.data ?? { ...DEFAULT_REMINDER_SETTINGS };
}

/**
 * Mengatur atau mereset override menit pengingat untuk satu jadwal tertentu.
 */
export async function updatePerScheduleReminder(
	scheduleId: string,
	payload: {
		reminder_minutes_override: number[] | null;
		notify_on_start_override?: boolean | null;
	}
): Promise<{
	reminder_minutes_override: number[] | null;
	notify_on_start_override: boolean | null;
}> {
	const res = await fetch(`/api/owner/jadwal/schedules/${scheduleId}/reminder`, {
		method: 'PUT',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		credentials: 'include',
		body: JSON.stringify(payload),
	});

	if (!res.ok) {
		const errJson = await res.json().catch(() => ({}));
		throw new Error(errJson.message || 'Gagal memperbarui pengingat agenda.');
	}

	const json = await res.json();
	return json.data?.schedule ?? payload;
}
