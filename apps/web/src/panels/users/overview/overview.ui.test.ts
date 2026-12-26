import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchOnboardingDetail, submitOnboarding } from './overview-api.service';
import {
	getOverviewDraft,
	isOverviewCompleted,
	markOverviewSeen,
	resetOverviewStatus,
	saveOverviewDraft
} from './overview-storage.service';
import { defaultOverviewData } from './overview.types';

describe('Overview Onboarding API & Storage Service', () => {
	afterEach(() => {
		vi.restoreAllMocks();
		vi.unstubAllGlobals();
	});

	it('persists and resets onboarding draft & completion flags safely in browser storage', () => {
		const store = new Map<string, string>();
		vi.stubGlobal('window', {});
		vi.stubGlobal('localStorage', {
			getItem: (k: string) => store.get(k) ?? null,
			setItem: (k: string, v: string) => store.set(k, v),
			removeItem: (k: string) => store.delete(k)
		});

		expect(isOverviewCompleted()).toBe(false);
		saveOverviewDraft({ businessName: 'Kopi Nusantara', ownerPhone: '6281385266775' });
		expect(getOverviewDraft().businessName).toBe('Kopi Nusantara');

		markOverviewSeen();
		expect(isOverviewCompleted()).toBe(true);

		resetOverviewStatus();
		expect(isOverviewCompleted()).toBe(false);
		expect(getOverviewDraft().businessName).toBe(defaultOverviewData.businessName);
	});

	it('submits onboarding payload atomically and fetches prefill detail', async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce({ ok: true, json: async () => ({ status: 'ok' }) })
			.mockResolvedValueOnce({
				ok: true,
				json: async () => ({
					status: 'ok',
					data: {
						userName: 'Rahman',
						businessName: 'Meseid ID',
						businessType: 'jasa',
						ownerPhone: '6281385266775',
						whatsappConnected: true,
						knowledgeBase: []
					}
				})
			});
		vi.stubGlobal('fetch', fetchMock);

		const submitRes = await submitOnboarding({
			...defaultOverviewData,
			businessName: 'Meseid ID',
			businessType: 'jasa',
			ownerPhone: '6281385266775',
			knowledgeBase: [{ id: '1', category: 'faq', title: 'Jam Buka', description: '08:00-17:00', onlyAssistant: false }]
		});
		expect(submitRes.success).toBe(true);
		expect((fetchMock.mock.calls[0]?.[1] as any)?.method).toBe('POST');

		const detail = await fetchOnboardingDetail();
		expect(detail?.businessName).toBe('Meseid ID');
		expect(detail?.whatsappConnected).toBe(true);
	});

	it('prevents Step4KnowledgeBase $effect from overwriting or remounting cards when user clears input', () => {
		const source = readFileSync(resolve(__dirname, 'components/Step4KnowledgeBase.svelte'), 'utf-8');
		expect(source).toContain("import { onMount, untrack } from 'svelte'");
		expect(source).toContain('let hasSynced = false;');
		expect(source).toContain('if (hasSynced || initialItems.length === 0) return;');
		expect(source).toContain('untrack(');
		expect(source).toMatch(/function triggerDraftSave\(\)[\s\S]*?hasSynced = true;/);
		expect(source).not.toContain('✓');
		expect(source.split(/\r?\n/).length).toBeLessThanOrEqual(400);
	});
});
