import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import { fetchBerandaSummary } from './beranda-api.service';
import { dismissOnboardingOffer } from '../overview/overview-api.service';

describe('Beranda Dashboard Data Service & Zero-Template Guard', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('fetches /api/owner/beranda/summary cleanly with credentials', async () => {
		const mockSummary = {
			timezone: 'Asia/Singapore',
			period: {
				monthStart: '2026-11-01',
				todayDate: '2026-11-22',
				monthLabel: '1–22 Nov 2026',
				weekStart: '2026-11-16',
				weekEnd: '2026-11-22',
				weekLabel: '16–22 Nov 2026'
			},
			metrics: {
				transactionsCount: 5,
				transactionsVerified: 3,
				cashBalance: 1200000,
				monthNetCashFlow: 450000,
				messagesTodayCount: 14,
				whatsappTodayCount: 12,
				telegramTodayCount: 2
			},
			weeklyFinance: {
				periodLabel: '16–22 Nov 2026 · 7 hari penuh',
				surplus: 450000,
				totalIncome: 600000,
				totalExpense: 150000,
				days: []
			},
			storeStatus: {
				isOpen: false,
				autoReplyEnabled: true,
				customerBookingEnabled: true,
				hoursLabel: 'Minggu · Tutup'
			},
			actionQueue: {
				pendingBookingsCount: 1,
				collisionBookingsCount: 0,
				unresolvedKbCount: 2,
				todayModerationCount: 0
			},
			recentActivities: []
		};

		const fetchMock = vi.fn().mockResolvedValue(
			new Response(JSON.stringify({ status: 'ok', data: { summary: mockSummary } }), { status: 200 })
		);
		vi.stubGlobal('fetch', fetchMock);

		const res = await fetchBerandaSummary();
		expect(res.metrics.cashBalance).toBe(1200000);
		expect(res.actionQueue.unresolvedKbCount).toBe(2);
		expect(fetchMock).toHaveBeenCalledWith(
			'/api/owner/beranda/summary',
			expect.objectContaining({ credentials: 'include' })
		);
	});

	it('throws sanitized error message when Beranda API fails', async () => {
		const fetchMock = vi.fn().mockResolvedValue(
			new Response(JSON.stringify({ error: 'INTERNAL_ERR', message: 'relation "x" failed' }), { status: 500 })
		);
		vi.stubGlobal('fetch', fetchMock);

		await expect(fetchBerandaSummary()).rejects.toThrow();
	});

	it('ensures no static demo template values remain in Beranda components', () => {
		const dir = join(__dirname, 'components');
		const files = [
			'MetricsCardsGrid.svelte',
			'WeeklyFinanceCard.svelte',
			'RecentActivityCard.svelte',
			'ChannelSummaryGrid.svelte',
			'BerandaHeader.svelte',
			'FirstTimeOnboardingBanner.svelte'
		];
		const forbiddenStrings = [
			'1–16 Oktober 2026',
			'Penjualan teh dicatat',
			'6.400 token',
			'Warung Bu Rina',
			'warungburina_demo_bot'
		];

		for (const file of files) {
			const content = readFileSync(join(dir, file), 'utf-8');
			for (const str of forbiddenStrings) {
				expect(content.includes(str)).toBe(false);
			}
		}
	});

	it('dismissOnboardingOffer calls POST /api/owner/onboarding/dismiss and JoinUsView lands on /dashboard', async () => {
		const fetchMock = vi.fn().mockResolvedValue(
			new Response(JSON.stringify({ status: 'ok', data: { onboardingOfferPending: false } }), { status: 200 })
		);
		vi.stubGlobal('fetch', fetchMock);
		vi.stubGlobal('localStorage', { setItem: vi.fn(), getItem: vi.fn(), removeItem: vi.fn() });

		const ok = await dismissOnboardingOffer();
		expect(ok).toBe(true);
		expect(fetchMock).toHaveBeenCalledWith(
			'/api/owner/onboarding/dismiss',
			expect.objectContaining({ method: 'POST', credentials: 'include' })
		);

		const joinUs = readFileSync(join(__dirname, '../../landing/JoinUsView.svelte'), 'utf-8');
		expect(joinUs).toContain("loginWithGoogle('/dashboard')");
		expect(joinUs).not.toContain("loginWithGoogle('/overview')");

		const authStore = readFileSync(join(__dirname, '../../../auth/authStore.ts'), 'utf-8');
		expect(authStore).not.toContain("window.location.replace('/overview')");
	});
});
