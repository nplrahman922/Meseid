import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	disconnectGoogleCalendar,
	fetchGoogleCalendars,
	formatIsoToZonedParts,
	getTzShortLabel,
	mapScheduleToConfirmedEvent,
	proposeBookingTime,
	respondBooking,
	selectGoogleCalendar,
	toLocalDateKey,
	zonedInputToIso
} from './jadwal-api.service';
import {
	fetchReminderSettings,
	updatePerScheduleReminder,
	updateReminderSettings
} from './reminder-api.service';
import { fetchBookingSettings, updateBookingSettings } from './booking-settings-api.service';

describe('Jadwal & Google Calendar Frontend Service', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('maps exact YYYY-MM-DD dateKey so day 1 never collides with day 11 or 21', () => {
		const ev1 = mapScheduleToConfirmedEvent(
			{
				id: 's1',
				owner_id: 'o1',
				google_event_id: null,
				title: 'Meeting Awal Bulan',
				start_at: '2026-11-01T02:00:00.000Z',
				end_at: '2026-11-01T03:00:00.000Z',
				status: 'confirmed',
				source: 'dashboard'
			},
			'Asia/Jakarta'
		);

		expect(ev1.dateKey).toBe('2026-11-01');
		expect(ev1.dateKey === '2026-11-11').toBe(false);
		expect(ev1.dateKey === '2026-11-21').toBe(false);
		expect(ev1.timeRange).toContain('WIB');
	});

	it('handles WITA / WIT timezone labels and local date boundaries properly', () => {
		expect(getTzShortLabel('Asia/Jakarta')).toBe('WIB');
		expect(getTzShortLabel('Asia/Makassar')).toBe('WITA');
		expect(getTzShortLabel('Asia/Jayapura')).toBe('WIT');

		// 2026-11-10T16:30:00Z = 2026-11-11 00:30 WITA (+08:00), still 2026-11-10 23:30 WIB (+07:00)
		expect(toLocalDateKey('2026-11-10T16:30:00.000Z', 'Asia/Jakarta')).toBe('2026-11-10');
		expect(toLocalDateKey('2026-11-10T16:30:00.000Z', 'Asia/Makassar')).toBe('2026-11-11');
	});

	it('converts modal date & time strictly in ownerTimezone (WITA, WIB, America/New_York)', () => {
		// 10:00 WITA (+08:00) = 02:00Z
		expect(zonedInputToIso('2026-11-14', '10:00', 'Asia/Makassar')).toBe('2026-11-14T02:00:00.000Z');
		// 10:00 WIB (+07:00) = 03:00Z
		expect(zonedInputToIso('2026-11-14', '10:00', 'Asia/Jakarta')).toBe('2026-11-14T03:00:00.000Z');
		// 10:00 America/New_York EST (-05:00 in November) = 15:00Z
		expect(zonedInputToIso('2026-11-14', '10:00', 'America/New_York')).toBe('2026-11-14T15:00:00.000Z');

		expect(formatIsoToZonedParts('2026-11-14T02:00:00.000Z', 'Asia/Makassar')).toEqual({
			dateStr: '2026-11-14',
			timeStr: '10:00'
		});
		expect(formatIsoToZonedParts('2026-11-14T02:00:00.000Z', 'Asia/Jakarta')).toEqual({
			dateStr: '2026-11-14',
			timeStr: '09:00'
		});
	});

	it('propagates API conflict errors on respondBooking and supports calendar selection, disconnect, and propose-time', async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce({
				ok: false,
				json: async () => ({ message: 'Slot waktu bertabrakan' })
			})
			.mockResolvedValueOnce({
				ok: true,
				json: async () => ({ data: [{ id: 'primary', summary: 'Usaha', primary: true }] })
			})
			.mockResolvedValueOnce({ ok: true, json: async () => ({ status: 'ok' }) })
			.mockResolvedValueOnce({ ok: true, json: async () => ({ status: 'ok' }) })
			.mockResolvedValueOnce({ ok: true, json: async () => ({ status: 'ok' }) });
		vi.stubGlobal('fetch', fetchMock);

		await expect(respondBooking('bk1', 'approve')).rejects.toThrow('Slot waktu bertabrakan');

		const cals = await fetchGoogleCalendars();
		expect(cals).toHaveLength(1);
		expect(cals[0]?.id).toBe('primary');

		await selectGoogleCalendar('cal-2');
		expect(fetchMock.mock.calls[2]?.[0]).toBe('/api/owner/jadwal/google-calendar');

		await proposeBookingTime('bk2', {
			proposedStartAt: '2026-11-12T03:00:00.000Z',
			proposedEndAt: '2026-11-12T04:00:00.000Z',
			note: 'Jam 10 kosong'
		});
		expect(fetchMock.mock.calls[3]?.[0]).toBe('/api/owner/jadwal/bookings/bk2/propose-time');

		await disconnectGoogleCalendar();
		expect(fetchMock.mock.calls[4]?.[0]).toBe('/api/owner/jadwal/google-disconnect');
	});

	it('TC-FE-01..03: fetches/updates global reminder settings, maps override per-meet, and updates/resets per-schedule reminder', async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce({
				ok: true,
				json: async () => ({
					data: {
						enabled: true,
						lead_minutes: [10],
						notify_on_start: true,
						preferred_channel: 'auto',
						custom_recipient: null
					}
				})
			})
			.mockResolvedValueOnce({
				ok: true,
				json: async () => ({
					data: {
						enabled: true,
						lead_minutes: [15],
						notify_on_start: true,
						preferred_channel: 'whatsapp',
						custom_recipient: null
					}
				})
			})
			.mockResolvedValueOnce({
				ok: true,
				json: async () => ({
					data: { schedule: { reminder_minutes_override: [20], notify_on_start_override: null } }
				})
			})
			.mockResolvedValueOnce({
				ok: true,
				json: async () => ({
					data: { schedule: { reminder_minutes_override: null, notify_on_start_override: null } }
				})
			});
		vi.stubGlobal('fetch', fetchMock);

		const globalCfg = await fetchReminderSettings();
		expect(globalCfg.lead_minutes).toEqual([10]);
		expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/owner/jadwal/reminder-settings');

		const updatedGlobal = await updateReminderSettings({ lead_minutes: [15], preferred_channel: 'whatsapp' });
		expect(updatedGlobal.lead_minutes).toEqual([15]);
		expect(updatedGlobal.preferred_channel).toBe('whatsapp');

		const mappedCustom = mapScheduleToConfirmedEvent(
			{
				id: 's-custom',
				owner_id: 'o1',
				google_event_id: 'g1',
				title: 'Meet A',
				start_at: '2026-11-15T08:00:00.000Z',
				end_at: '2026-11-15T09:00:00.000Z',
				status: 'confirmed',
				source: 'dashboard',
				reminder_minutes_override: [20]
			},
			'Asia/Makassar'
		);
		expect(mappedCustom.reminderMinutesOverride).toEqual([20]);

		const customRes = await updatePerScheduleReminder('s-custom', { reminder_minutes_override: [20] });
		expect(customRes.reminder_minutes_override).toEqual([20]);
		expect(fetchMock.mock.calls[2]?.[0]).toBe('/api/owner/jadwal/schedules/s-custom/reminder');

		const resetRes = await updatePerScheduleReminder('s-custom', { reminder_minutes_override: null });
		expect(resetRes.reminder_minutes_override).toBeNull();
	});

	it('TC-FE-04: fetches and updates customer booking ON/OFF switch and owner notification settings', async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce({
				ok: true,
				json: async () => ({
					data: {
						enabled: false,
						notify_owner: true,
						notify_channel: 'auto',
						notify_customer_on_decision: true,
						custom_recipient: null
					}
				})
			})
			.mockResolvedValueOnce({
				ok: true,
				json: async () => ({
					data: {
						enabled: true,
						notify_owner: true,
						notify_channel: 'whatsapp',
						notify_customer_on_decision: false,
						custom_recipient: null
					}
				})
			});
		vi.stubGlobal('fetch', fetchMock);

		const initial = await fetchBookingSettings();
		expect(initial.enabled).toBe(false);
		expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/owner/jadwal/booking-settings');

		const saved = await updateBookingSettings({
			enabled: true,
			notify_channel: 'whatsapp',
			notify_customer_on_decision: false
		});
		expect(saved.enabled).toBe(true);
		expect(saved.notify_channel).toBe('whatsapp');
		expect(saved.notify_customer_on_decision).toBe(false);
		expect(fetchMock.mock.calls[1]?.[0]).toBe('/api/owner/jadwal/booking-settings');
	});
});
