import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import {
	fetchAdminOwnerDetail,
	fetchAdminOwners,
	getPlanBadgeMeta,
	grantOwnerCreditUsd,
	setOwnerProMode
} from './daftar-owner-api.service';

describe('Admin Daftar Owner API Service & Hygiene Guard', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('fetches paginated/filtered owners from /api/admin/owners with credentials', async () => {
		const mockRes = {
			status: 'ok',
			items: [
				{
					ownerId: '550e8400-e29b-41d4-a716-446655440000',
					userId: '550e8400-e29b-41d4-a716-446655440001',
					email: 'owner@contoh.id',
					businessName: 'Toko Contoh',
					businessType: 'retail',
					timezone: 'Asia/Jakarta',
					status: 'active',
					suspendedReason: null,
					onboardingCompleted: true,
					planTier: 'pro_saldo',
					planName: 'Pro',
					subscriptionStatus: 'active',
					subscriptionEndsAt: '2026-12-22T00:00:00Z',
					proIsUnlimited: false,
					whatsappConnected: 1,
					whatsappTotal: 1,
					telegramConnected: 0,
					telegramTotal: 0,
					googleStatus: 'connected',
					includedBalanceUsd: 1.25,
					topupBalanceUsd: 2.0,
					totalCreditUsd: 3.25,
					aiRequests30d: 48,
					aiTokens30d: 120000,
					createdAt: '2026-11-01T00:00:00Z'
				}
			],
			pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
			summary: {
				totalOwners: 1,
				activeOwners: 1,
				suspendedOwners: 0,
				freeOwners: 0,
				proSaldoOwners: 1,
				proUnlimitedOwners: 0
			},
			fxRateIdr: 18290
		};

		const fetchMock = vi
			.fn()
			.mockResolvedValue(new Response(JSON.stringify(mockRes), { status: 200 }));
		vi.stubGlobal('fetch', fetchMock);

		const res = await fetchAdminOwners({
			search: 'contoh',
			status: 'active',
			plan: 'pro_saldo',
			sort: 'credit_desc',
			page: 1,
			limit: 20
		});

		expect(res.items).toHaveLength(1);
		expect(res.summary.proSaldoOwners).toBe(1);
		expect(fetchMock).toHaveBeenCalledWith(
			'/api/admin/owners?search=contoh&status=active&plan=pro_saldo&sort=credit_desc&page=1&limit=20',
			expect.objectContaining({ method: 'GET', credentials: 'include' })
		);
	});

	it('fetches owner detail and calls grant-credit / pro-mode mutations cleanly', async () => {
		const ownerId = '550e8400-e29b-41d4-a716-446655440000';
		const detailPayload = {
			status: 'ok',
			owner: {
				ownerId,
				userId: '550e8400-e29b-41d4-a716-446655440001',
				email: 'owner@contoh.id',
				userStatus: 'active',
				businessName: 'Toko Contoh',
				businessType: 'retail',
				timezone: 'Asia/Jakarta',
				status: 'active',
				suspendedReason: null,
				onboardingCompleted: true,
				createdAt: '2026-11-01T00:00:00Z',
				updatedAt: '2026-11-22T00:00:00Z'
			},
			subscription: {
				planTier: 'pro_saldo',
				planName: 'Pro',
				status: 'active',
				currentPeriodStart: null,
				currentPeriodEnd: null,
				cancelAtPeriodEnd: false,
				proIsUnlimited: false
			},
			wallet: {
				includedBalanceUsd: 1,
				includedAllowanceUsd: 2,
				includedResetsAt: null,
				topupBalanceUsd: 0,
				totalCreditUsd: 1,
				dailySpentUsd: 0,
				freeWeeklySpentUsd: 0,
				fxRateIdr: 18290,
				activeLots: []
			},
			channels: [],
			google: {
				status: 'disconnected',
				hasCalendarScope: false,
				hasDriveScope: false,
				updatedAt: null
			},
			usage30d: {
				requestsCount: 10,
				totalTokens: 5000,
				providerCostUsd: 0.01,
				billedCostUsd: 0.02,
				avgLatencyMs: 900
			},
			recentPayments: []
		};

		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce(new Response(JSON.stringify(detailPayload), { status: 200 }))
			.mockResolvedValueOnce(
				new Response(JSON.stringify({ status: 'ok', message: 'Kredit berhasil ditambahkan', data: {} }), {
					status: 200
				})
			)
			.mockResolvedValueOnce(
				new Response(JSON.stringify({ status: 'ok', message: 'Mode Pro diperbarui', data: {} }), {
					status: 200
				})
			);
		vi.stubGlobal('fetch', fetchMock);

		const detail = await fetchAdminOwnerDetail(ownerId);
		expect(detail.owner.ownerId).toBe(ownerId);

		const grantRes = await grantOwnerCreditUsd({ ownerId, amountUsd: 2.5, expiresDays: 90 });
		expect(grantRes.message).toContain('Kredit');
		expect(fetchMock).toHaveBeenNthCalledWith(
			2,
			'/api/admin/billing/grant-credit',
			expect.objectContaining({ method: 'POST', credentials: 'include' })
		);

		const proRes = await setOwnerProMode({ ownerId, isUnlimited: true, reason: 'VIP' });
		expect(proRes.message).toContain('Pro');
		expect(fetchMock).toHaveBeenNthCalledWith(
			3,
			'/api/admin/billing/pro-mode',
			expect.objectContaining({ method: 'PUT', credentials: 'include' })
		);

		expect(getPlanBadgeMeta('pro_unlimited').label).toBe('Pro Unlimited');
		expect(getPlanBadgeMeta('free').label).toBe('Gratis');
	});

	it('enforces AGENTS.md file line limits (< 400) and zero hardcoded demo tenants', () => {
		const files = [
			'daftar-owner.types.ts',
			'daftar-owner-api.service.ts',
			'DaftarOwnerRoot.svelte',
			'components/DaftarOwnerHeader.svelte',
			'components/OwnerFilterBar.svelte',
			'components/OwnersMetadataTable.svelte',
			'components/OwnerQuickActionsPanel.svelte',
			'components/OwnerDetailDrawer.svelte'
		];

		for (const rel of files) {
			const content = readFileSync(join(__dirname, rel), 'utf-8');
			expect(content.split('\n').length).toBeLessThanOrEqual(400);
			expect(content.includes('Warung Bu Rina')).toBe(false);
			expect(content.includes('EnBee')).toBe(false);
		}
	});
});
