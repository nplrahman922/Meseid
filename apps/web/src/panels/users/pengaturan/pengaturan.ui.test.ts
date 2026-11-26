import fs from 'node:fs';
import path from 'node:path';
import { render } from 'svelte/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PengaturanRoot from './PengaturanRoot.svelte';
import {
	deleteOwnerAccount,
	exportOwnerArchive,
	fetchOwnerProfile,
	updateOwnerProfile
} from './pengaturan-api.service';

describe('Pengaturan Profil Owner/Usaha, Ekspor Data & Erasure API Service', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('fetches and updates owner_name, business profile & timezone via /api/owner/profile', async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce({
				ok: true,
				json: async () => ({
					user: { id: 'u1', email: 'nplrahman992@gmail.com', role: 'owner' },
					owner: {
						id: 'o1',
						owner_name: 'Rahman',
						business_name: 'Meseid ID',
						business_type: 'jasa',
						business_description: 'Samarinda',
						phone: '6281385266775',
						timezone: 'Asia/Singapore',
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
							owner_name: 'Rahman Updated',
							business_name: 'Meseid ID',
							business_type: 'jasa',
							phone: '6281385266775',
							timezone: 'Asia/Singapore'
						}
					}
				})
			});
		vi.stubGlobal('fetch', fetchMock);

		const profile = await fetchOwnerProfile();
		expect(profile.user.email).toBe('nplrahman992@gmail.com');
		expect(profile.owner.owner_name).toBe('Rahman');

		const updated = await updateOwnerProfile({
			owner_name: 'Rahman Updated',
			business_name: 'Meseid ID',
			phone: '6281385266775',
			timezone: 'Asia/Singapore'
		});
		expect(updated.owner_name).toBe('Rahman Updated');
		expect((fetchMock.mock.calls[1]?.[1] as any)?.method).toBe('PUT');
	});

	it('downloads real zip archive from GET /api/owner/account/export & executes DELETE /api/owner/account', async () => {
		const fakeBlob = new Blob(['PK\x03\x04'], { type: 'application/zip' });
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce({
				ok: true,
				headers: new Headers({
					'Content-Disposition': 'attachment; filename="meseid-ekspor-meseid-id-2026-11-22.zip"'
				}),
				blob: async () => fakeBlob
			})
			.mockResolvedValueOnce({
				ok: true,
				json: async () => ({
					status: 'ok',
					message: 'Seluruh data akun Anda telah berhasil dihapus sesuai UU PDP.'
				})
			});
		vi.stubGlobal('fetch', fetchMock);

		const exportRes = await exportOwnerArchive();
		expect(exportRes.filename).toBe('meseid-ekspor-meseid-id-2026-11-22.zip');
		expect(exportRes.blob.size).toBeGreaterThan(0);
		expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/owner/account/export');

		const delRes = await deleteOwnerAccount('HAPUS MESEID ID');
		expect(delRes.message).toContain('UU PDP');
		expect(fetchMock.mock.calls[1]?.[0]).toBe('/api/owner/account');
		expect((fetchMock.mock.calls[1]?.[1] as any)?.method).toBe('DELETE');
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

	it('contains zero legacy demo placeholders or fake setTimeout export simulation in Pengaturan UI', () => {
		const dir = __dirname;
		const filesToCheck = [
			'PengaturanRoot.svelte',
			'components/PengaturanHeader.svelte',
			'components/ProfilOwnerCard.svelte',
			'components/ProfilUsahaCard.svelte',
			'components/EksporDataCard.svelte',
			'components/HapusDataUuPdpCard.svelte'
		];
		const banned = ['Warung Bu Rina', 'Bu Rina', 'rina@contoh.invalid', '16 Oktober 2026'];
		for (const rel of filesToCheck) {
			const content = fs.readFileSync(path.join(dir, rel), 'utf8');
			for (const b of banned) {
				expect(content).not.toContain(b);
			}
		}
		const eksporContent = fs.readFileSync(path.join(dir, 'components/EksporDataCard.svelte'), 'utf8');
		expect(eksporContent).not.toContain('setTimeout');
	});

	it('renders PengaturanRoot cleanly without reactive loop errors', () => {
		const rootContent = fs.readFileSync(path.join(__dirname, 'PengaturanRoot.svelte'), 'utf8');
		expect(rootContent).toContain('untrack');

		const { body } = render(PengaturanRoot, {
			props: {
				businessName: 'Meseid ID',
				userName: 'Rahman',
				role: 'Owner',
				dateText: 'Minggu, 22 Nov 2026'
			}
		});
		expect(body).toContain('Pengaturan');
		expect(body).toContain('Profil Owner');
		expect(body).toContain('Baca Kebijakan Privasi');
		expect(body).toContain('Minta &amp; unduh ekspor data');
		expect(body).toContain('HAPUS MESEID ID');
	});
});
