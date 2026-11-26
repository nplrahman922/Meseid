import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import {
	fetchAdminAuditLogs,
	fetchOwnersByStatus,
	suspendOwnerAccount,
	unsuspendOwnerAccount
} from './penangguhan-akun-api.service';

describe('Admin Penangguhan Akun API Service & Hygiene Guard', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('calls owners list, suspend, unsuspend, and audit-logs endpoints cleanly', async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce(
				new Response(
					JSON.stringify({
						status: 'ok',
						items: [],
						summary: { totalOwners: 1, activeOwners: 1, suspendedOwners: 0 }
					}),
					{ status: 200 }
				)
			)
			.mockResolvedValueOnce(
				new Response(JSON.stringify({ status: 'ok', message: 'Akun ditangguhkan' }), { status: 200 })
			)
			.mockResolvedValueOnce(
				new Response(JSON.stringify({ status: 'ok', message: 'Akun diaktifkan kembali' }), { status: 200 })
			)
			.mockResolvedValueOnce(
				new Response(
					JSON.stringify({
						status: 'ok',
						items: [],
						availableActions: ['SUSPEND_OWNER', 'UNSUSPEND_OWNER'],
						pagination: { page: 1, limit: 25, total: 0, totalPages: 1 }
					}),
					{ status: 200 }
				)
			);

		vi.stubGlobal('fetch', fetchMock);

		const active = await fetchOwnersByStatus('active', 50);
		expect(active.items).toEqual([]);
		expect(fetchMock).toHaveBeenNthCalledWith(
			1,
			'/api/admin/owners?status=active&limit=50',
			expect.objectContaining({ method: 'GET', credentials: 'include' })
		);

		await suspendOwnerAccount('owner-1', 'Pelanggaran syarat layanan berulang');
		expect(fetchMock).toHaveBeenNthCalledWith(
			2,
			'/api/admin/owners/owner-1/suspend',
			expect.objectContaining({ method: 'POST', credentials: 'include' })
		);

		await unsuspendOwnerAccount('owner-1', 'Masalah sudah selesai diverifikasi');
		expect(fetchMock).toHaveBeenNthCalledWith(
			3,
			'/api/admin/owners/owner-1/unsuspend',
			expect.objectContaining({ method: 'POST', credentials: 'include' })
		);

		const audit = await fetchAdminAuditLogs({ action: 'SUSPEND_OWNER', page: 1, limit: 25 });
		expect(audit.availableActions).toContain('SUSPEND_OWNER');
		expect(fetchMock).toHaveBeenNthCalledWith(
			4,
			'/api/admin/audit-logs?action=SUSPEND_OWNER&page=1&limit=25',
			expect.objectContaining({ method: 'GET', credentials: 'include' })
		);
	});

	it('enforces AGENTS.md file line limits (< 400) across all penangguhan-akun & suspended screen files', () => {
		const files = [
			'penangguhan-akun.types.ts',
			'penangguhan-akun-api.service.ts',
			'PenangguhanAkunRoot.svelte',
			'components/SuspendOwnerFormCard.svelte',
			'components/SuspendedOwnersListCard.svelte',
			'components/AdminAuditLogTableCard.svelte',
			'../AdminDashboard.svelte',
			'../../users/components/OwnerSuspendedScreen.svelte',
			'../../users/UserDashboard.svelte'
		];
		for (const rel of files) {
			const lines = readFileSync(join(__dirname, rel), 'utf8').split('\n').length;
			expect(lines).toBeLessThanOrEqual(400);
		}
	});
});
