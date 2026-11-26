import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import {
	fetchAdminPayments,
	fetchFreePolicies,
	fetchFxAndPricing,
	reconcileAdminPayment,
	resetAllPricingAuto,
	resetPlanPriceAuto,
	resetTopupPackageAuto,
	updatePlanPrice,
	updateTopupPackage
} from './kuota-paket-api.service';

describe('Admin Kuota & Paket API Service & Hygiene Guard', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('calls FX/pricing, manual override, reset-auto, policies, and payment reconcile endpoints cleanly', async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce(
				new Response(
					JSON.stringify({
						status: 'ok',
						fx: { rawRateIdr: 18291, fxBufferPct: 0.03, appliedRateIdr: 18840, roundingStepIdr: 500, source: 'open.er-api.com', fetchedAt: '2026-11-23T00:00:00Z' },
						plans: [],
						topupPackages: []
					}),
					{ status: 200 }
				)
			)
			.mockResolvedValueOnce(new Response(JSON.stringify({ status: 'ok', message: 'Updated plan' }), { status: 200 }))
			.mockResolvedValueOnce(new Response(JSON.stringify({ status: 'ok', message: 'Reset plan' }), { status: 200 }))
			.mockResolvedValueOnce(new Response(JSON.stringify({ status: 'ok', message: 'Updated topup' }), { status: 200 }))
			.mockResolvedValueOnce(new Response(JSON.stringify({ status: 'ok', message: 'Reset topup' }), { status: 200 }))
			.mockResolvedValueOnce(new Response(JSON.stringify({ status: 'ok', message: 'Reset all' }), { status: 200 }))
			.mockResolvedValueOnce(new Response(JSON.stringify({ status: 'ok', data: [] }), { status: 200 }))
			.mockResolvedValueOnce(
				new Response(
					JSON.stringify({
						status: 'ok',
						items: [],
						pagination: { page: 1, limit: 15, total: 0, totalPages: 1 },
						summary: { totalOrders: 0, paidOrders: 0, pendingOrders: 0, failedOrders: 0, totalPaidIdr: 0 }
					}),
					{ status: 200 }
				)
			)
			.mockResolvedValueOnce(new Response(JSON.stringify({ status: 'ok', message: 'Reconciled' }), { status: 200 }));
		vi.stubGlobal('fetch', fetchMock);

		const fx = await fetchFxAndPricing();
		expect(fx.fx.appliedRateIdr).toBe(18840);

		await updatePlanPrice('pp-1', { manualPriceIdr: 79000 });
		expect(fetchMock).toHaveBeenNthCalledWith(
			2,
			'/api/admin/billing/plan-prices/pp-1',
			expect.objectContaining({ method: 'PUT', credentials: 'include' })
		);

		await resetPlanPriceAuto('pp-1');
		expect(fetchMock).toHaveBeenNthCalledWith(
			3,
			'/api/admin/billing/plan-prices/pp-1/reset-auto',
			expect.objectContaining({ method: 'POST', credentials: 'include' })
		);

		await updateTopupPackage('tp-1', { manualPriceIdr: 50000 });
		await resetTopupPackageAuto('tp-1');
		await resetAllPricingAuto();
		await fetchFreePolicies();
		const pays = await fetchAdminPayments({ status: 'pending' });
		expect(pays.items).toEqual([]);
		await reconcileAdminPayment('MSD-TOP-123');
		expect(fetchMock).toHaveBeenNthCalledWith(
			9,
			'/api/admin/billing/payments/MSD-TOP-123/reconcile',
			expect.objectContaining({ method: 'POST', credentials: 'include' })
		);
	});

	it('enforces AGENTS.md file line limits (< 400) across all kuota-paket files', () => {
		const files = [
			'kuota-paket.types.ts',
			'kuota-paket-api.service.ts',
			'KuotaPaketRoot.svelte',
			'components/FxAndPlansSummaryCard.svelte',
			'components/EditPricingModal.svelte',
			'components/FreeQuotaPolicyCard.svelte',
			'components/OwnerCreditGrantCard.svelte',
			'components/MidtransTransactionsCard.svelte'
		];
		for (const rel of files) {
			const content = readFileSync(join(__dirname, rel), 'utf-8');
			expect(content.split('\n').length).toBeLessThanOrEqual(400);
		}
	});
});
