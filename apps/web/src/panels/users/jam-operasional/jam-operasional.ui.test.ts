import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildAdminPreviewHoursReply } from './business-hours-summary.util';
import { fetchJamOperasional, saveJamOperasional } from './jam-operasional-api.service';

describe('Jam Operasional Summary Util & API Service', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('formats 24-hour, closed, uniform-hours and varied-hours replies with WIB/WITA/WIT', () => {
		expect(buildAdminPreviewHoursReply({ is24Hours: true, weekly: [] } as any, 'Asia/Jakarta')).toContain('24 jam nonstop');

		expect(
			buildAdminPreviewHoursReply(
				{ is24Hours: false, weekly: [{ dayName: 'Senin', isOpen: false, openTime: '08:00', closeTime: '17:00' }] } as any,
				'Asia/Makassar'
			)
		).toContain('tutup sementara');

		const uniform = buildAdminPreviewHoursReply(
			{
				is24Hours: false,
				weekly: [
					{ dayName: 'Senin', isOpen: true, openTime: '08:00', closeTime: '17:00' },
					{ dayName: 'Selasa', isOpen: true, openTime: '08:00', closeTime: '17:00' }
				]
			} as any,
			'Asia/Makassar'
		);
		expect(uniform).toContain('Senin–Selasa pukul 08:00–17:00 WITA');

		const varied = buildAdminPreviewHoursReply(
			{
				is24Hours: false,
				weekly: [
					{ dayName: 'Senin', isOpen: true, openTime: '08:00', closeTime: '17:00' },
					{ dayName: 'Sabtu', isOpen: true, openTime: '09:00', closeTime: '14:00' }
				]
			} as any,
			'Asia/Jayapura'
		);
		expect(varied).toContain('Jam buka kami (WIT): Senin 08:00–17:00, Sabtu 09:00–14:00');
	});

	it('fetches and saves business hours via /api/owner/jam-operasional', async () => {
		const payload: any = { business_hours: { is24Hours: false, weekly: [] }, holidays: [] };
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce({ ok: true, json: async () => ({ status: 'ok', data: payload }) })
			.mockResolvedValueOnce({ ok: true, json: async () => ({ status: 'ok', data: payload }) });
		vi.stubGlobal('fetch', fetchMock);

		const loaded = await fetchJamOperasional();
		expect(loaded.business_hours.is24Hours).toBe(false);

		const saved = await saveJamOperasional(payload);
		expect(saved.business_hours.is24Hours).toBe(false);
		expect((fetchMock.mock.calls[1]?.[1] as any)?.method).toBe('PUT');
	});
});
