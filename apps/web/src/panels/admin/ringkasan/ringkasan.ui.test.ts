import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import {
	fetchAdminOverview,
	formatCompactNumber,
	formatIdr,
	formatUsd
} from './ringkasan-api.service';

describe('Admin Ringkasan API Service & Hygiene Guard', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('fetches /api/admin/overview with selected period and credentials', async () => {
		const mockPayload = {
			status: 'ok',
			period: { key: '7d', label: '7 Hari Terakhir', fromIso: '2026-11-16T00:00:00Z', toIso: '2026-11-22T12:00:00Z' },
			stats: {
				users: 10,
				owners: 8,
				activeOwners: 7,
				suspendedOwners: 1,
				onboardingCompletedOwners: 6,
				freeOwners: 5,
				proSaldoOwners: 2,
				proUnlimitedOwners: 1,
				newOwnersInPeriod: 2
			},
			channels: {
				whatsappConnected: 4,
				whatsappDisconnected: 1,
				whatsappTotal: 5,
				telegramConnected: 2,
				telegramDisconnected: 0,
				telegramTotal: 2
			},
			ai: {
				requestsCount: 120,
				chatRequestsCount: 90,
				guardrailRequestsCount: 30,
				failedRequestsCount: 2,
				avgLatencyMs: 2450,
				inputTokens: 450000,
				outputTokens: 65000,
				totalTokens: 515000,
				providerCostUsd: 0.12,
				billedCostUsd: 0.15,
				marginUsd: 0.03,
				estimatedCostUsd: 0.15,
				fxRateIdr: 18290,
				topModels: [],
				dailyTrend: []
			},
			revenue: {
				paidOrdersCount: 3,
				pendingOrdersCount: 1,
				failedOrdersCount: 0,
				grossIdr: 274500,
				subscriptionPaidIdr: 183000,
				topupPaidIdr: 91500,
				activeProSubscriptions: 3
			},
			health: {
				openAlertsCount: 0,
				criticalAlertsCount: 0,
				highAlertsCount: 0,
				errors24hTotal: 0,
				warnings24hTotal: 1,
				errors24hByComponent: [],
				recentOpenAlerts: []
			},
			services: {
				database: { status: 'healthy', latencyMs: 12 },
				redis: { status: 'healthy', latencyMs: 3 },
				botGateway: { status: 'healthy', latencyMs: 18, whatsappActiveSessions: 4, telegramActiveBots: 2 },
				fxRateIdr: 18290,
				fxSource: 'open.er-api.com',
				lastFxSyncAt: '2026-11-22T10:13:47Z',
				aiModelsTotal: 517,
				aiModelsEnabled: 42,
				lastAiCatalogSyncAt: '2026-11-22T10:13:42Z'
			},
			generatedAt: '2026-11-22T12:00:00Z'
		};

		const fetchMock = vi.fn().mockResolvedValue(
			new Response(JSON.stringify(mockPayload), { status: 200 })
		);
		vi.stubGlobal('fetch', fetchMock);

		const res = await fetchAdminOverview('7d');
		expect(res.stats.owners).toBe(8);
		expect(res.ai.marginUsd).toBe(0.03);
		expect(res.services.botGateway.status).toBe('healthy');
		expect(fetchMock).toHaveBeenCalledWith(
			'/api/admin/overview?period=7d',
			expect.objectContaining({ method: 'GET', credentials: 'include' })
		);
	});

	it('throws clean auth error on 403 and formats IDR/USD/compact numbers', async () => {
		vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 403 })));
		await expect(fetchAdminOverview('today')).rejects.toThrow('Sesi Admin tidak valid');

		expect(formatUsd(0.025)).toBe('$0.0250');
		expect(formatCompactNumber(1_250_000)).toBe('1.25 jt');
		expect(formatIdr(91500)).toContain('91.500');
	});

	it('ensures no demo fallback names remain in AdminDashboard & Ringkasan components', () => {
		const files = [
			join(__dirname, '../AdminDashboard.svelte'),
			join(__dirname, '../../../components/AdminSidebar.svelte'),
			join(__dirname, 'RingkasanRoot.svelte'),
			join(__dirname, 'components/AdminKpiGrid.svelte')
		];
		for (const filePath of files) {
			const content = readFileSync(filePath, 'utf-8');
			expect(content.includes('Warung Bu Rina')).toBe(false);
			expect(content.includes('Dewi')).toBe(false);
		}
	});
});
