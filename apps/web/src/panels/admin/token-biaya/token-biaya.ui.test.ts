import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import {
	fetchAdminProviderCredits,
	fetchAdminTokenAnalytics,
	formatShortDayLabel,
	getFeatureLabel
} from './token-biaya-api.service';

describe('Admin Token & Biaya API Service & Hygiene Guard', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('fetches /api/admin/telemetry/tokens with period, custom range, feature, and billingMode', async () => {
		const mockPayload = {
			status: 'ok',
			period: {
				key: 'custom',
				label: '2026-11-15 s/d 2026-11-22 (WIB)',
				fromIso: '2026-11-14T17:00:00Z',
				toIso: '2026-11-22T16:59:59Z',
				fromDate: '2026-11-15',
				toDate: '2026-11-22'
			},
			filters: { feature: 'chat', billingMode: 'pro_wallet' },
			fx: { rateIdr: 18291, source: 'open.er-api.com', syncedAt: '2026-11-22T10:13:47Z' },
			summary: {
				requestsCount: 51,
				chatRequestsCount: 51,
				guardrailRequestsCount: 0,
				otherRequestsCount: 0,
				okCount: 51,
				errorCount: 0,
				timeoutCount: 0,
				errorRatePct: 0,
				inputTokens: 520000,
				outputTokens: 96083,
				totalTokens: 616083,
				providerCostUsd: 0.211843,
				billedCostUsd: 0.264807,
				marginUsd: 0.052964,
				estimatedCostUsd: 0.264807,
				avgLatencyMs: 3200,
				p95LatencyMs: 6800
			},
			reconciliation: {
				proDeductedUsd: 0.299687,
				proUnlimitedSubsidyUsd: 0,
				freeSubsidyUsd: 0,
				overageUncollectedUsd: 0,
				adminGrantUsd: 0,
				totalSubsidyUsd: 0
			},
			dailyTrend: [],
			models: [],
			byFeature: [],
			topOwners: [],
			generatedAt: '2026-11-22T14:00:00Z'
		};

		const fetchMock = vi
			.fn()
			.mockResolvedValue(new Response(JSON.stringify(mockPayload), { status: 200 }));
		vi.stubGlobal('fetch', fetchMock);

		const res = await fetchAdminTokenAnalytics({
			period: 'custom',
			from: '2026-11-15',
			to: '2026-11-22',
			feature: 'chat',
			billingMode: 'pro_wallet'
		});

		expect(res.summary.totalTokens).toBe(616083);
		expect(res.reconciliation.proDeductedUsd).toBe(0.299687);
		expect(fetchMock).toHaveBeenCalledWith(
			'/api/admin/telemetry/tokens?period=custom&from=2026-11-15&to=2026-11-22&feature=chat&billingMode=pro_wallet',
			expect.objectContaining({ method: 'GET', credentials: 'include' })
		);
	});

	it('throws auth error on 401 and formats feature & date labels cleanly', async () => {
		vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 401 })));
		await expect(fetchAdminTokenAnalytics({ period: '30d' })).rejects.toThrow(
			'Sesi Admin tidak valid'
		);

		expect(getFeatureLabel('guardrail')).toBe('Guardrail');
		expect(formatShortDayLabel('2026-11-22')).toBe('22 Nov');

		const credMock = vi.fn().mockResolvedValue(
			new Response(
				JSON.stringify({
					status: 'ok',
					fxRateIdr: 18276,
					checkedAt: '2026-11-23T08:00:00Z',
					totals: {
						totalLiveBalanceUsd: 19.28,
						totalLiveUsedUsd: 5.72,
						liveBalanceProvidersCount: 2,
						totalProvidersCount: 3
					},
					providers: []
				}),
				{ status: 200 }
			)
		);
		vi.stubGlobal('fetch', credMock);
		const creds = await fetchAdminProviderCredits();
		expect(creds.totals.totalLiveBalanceUsd).toBe(19.28);
		expect(credMock).toHaveBeenCalledWith(
			'/api/admin/telemetry/provider-credits',
			expect.objectContaining({ method: 'GET', credentials: 'include' })
		);
	});

	it('enforces AGENTS.md file line limits (< 400) and zero hardcoded demo strings', () => {
		const files = [
			'token-biaya.types.ts',
			'token-biaya-api.service.ts',
			'TokenBiayaRoot.svelte',
			'components/TokenSummaryHeader.svelte',
			'components/ProviderCreditsBalanceCard.svelte',
			'components/TokenCostStatsGrid.svelte',
			'components/DailyCostTrendChart.svelte',
			'components/ModelUsageBreakdownTable.svelte',
			'components/TopTenantsUsageTable.svelte'
		];
		for (const rel of files) {
			const content = readFileSync(join(__dirname, rel), 'utf-8');
			expect(content.split('\n').length).toBeLessThanOrEqual(400);
			expect(content.includes('Warung Bu Rina')).toBe(false);
			expect(content.includes('EnBee')).toBe(false);
		}
	});
});
