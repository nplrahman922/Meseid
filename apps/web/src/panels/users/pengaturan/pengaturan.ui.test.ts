import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchOwnerProfile, updateOwnerProfile } from './pengaturan-api.service';

describe('Pengaturan Profil Usaha & Timezone API Service', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('fetches and updates owner business profile & timezone via /api/owner/profile', async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce({
				ok: true,
				json: async () => ({
					user: { id: 'u1', email: 'nplrahman992@gmail.com', role: 'owner' },
					owner: {
						id: 'o1',
						business_name: 'Meseid ID',
						business_type: 'jasa',
						business_description: 'Samarinda',
						timezone: 'Asia/Makassar',
						onboarding_completed: true,
						status: 'active'
					}
				})
			})
			.mockResolvedValueOnce({
				ok: true,
				json: async () => ({
					status: 'success',
					data: {
						owner: {
							id: 'o1',
							business_name: 'Meseid ID',
							business_type: 'jasa',
							timezone: 'Asia/Makassar'
						}
					}
				})
			});
		vi.stubGlobal('fetch', fetchMock);

		const profile = await fetchOwnerProfile();
		expect(profile.user.email).toBe('nplrahman992@gmail.com');
		expect(profile.owner.timezone).toBe('Asia/Makassar');
		expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/owner/profile');

		const updated = await updateOwnerProfile({
			business_name: 'Meseid ID',
			business_type: 'jasa',
			timezone: 'Asia/Makassar'
		});
		expect(updated.timezone).toBe('Asia/Makassar');
		expect(fetchMock.mock.calls[1]?.[0]).toBe('/api/owner/profile');
		expect((fetchMock.mock.calls[1]?.[1] as any)?.method).toBe('PUT');
	});

	it('throws meaningful error message when timezone update fails', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn().mockResolvedValueOnce({
				ok: false,
				json: async () => ({ message: 'Timezone tidak valid.' })
			})
		);

		await expect(updateOwnerProfile({ timezone: 'Invalid/TZ' })).rejects.toThrow(
			'Timezone tidak valid.'
		);
	});
});
