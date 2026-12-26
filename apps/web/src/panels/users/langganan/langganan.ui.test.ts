import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	createMidtransCheckout,
	fetchBillingPackages,
	fetchBillingSummary,
	fetchCreditLedger,
	fetchPaymentHistory,
	reconcilePendingOrder
} from './langganan-api.service';

describe('Langganan Free/Pro, Kredit USD & Midtrans API Service', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('fetches billing summary, packages, history & credit ledger cleanly', async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce({ ok: true, text: async () => JSON.stringify({ data: { planName: 'pro', balanceUsd: 4.5 } }) })
			.mockResolvedValueOnce({ ok: true, text: async () => JSON.stringify({ data: { packages: [{ code: 'pro-saldo' }] } }) })
			.mockResolvedValueOnce({ ok: true, text: async () => JSON.stringify({ data: [{ orderId: 'ORD-1', status: 'paid' }] }) })
			.mockResolvedValueOnce({ ok: true, text: async () => JSON.stringify({ data: [{ id: 'led-1', deltaUsd: -0.002 }] }) });
		vi.stubGlobal('fetch', fetchMock);

		const summary: any = await fetchBillingSummary();
		expect(summary.planName).toBe('pro');

		const packages: any = await fetchBillingPackages();
		expect(packages.packages).toHaveLength(1);

		const history = await fetchPaymentHistory(10);
		expect(history).toHaveLength(1);
		expect(fetchMock.mock.calls[2]?.[0]).toBe('/api/billing/history?limit=10');

		const ledger = await fetchCreditLedger(25);
		expect(ledger).toHaveLength(1);
		expect(fetchMock.mock.calls[3]?.[0]).toBe('/api/billing/ledger?limit=25');
	});

	it('creates Midtrans checkout session and reconciles pending orders via POST', async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce({
				ok: true,
				text: async () => JSON.stringify({ data: { orderId: 'ORD-99', snapToken: 'snap-xyz' } })
			})
			.mockResolvedValueOnce({
				ok: true,
				text: async () => JSON.stringify({ data: { reconciled: true, orderId: 'ORD-99', status: 'settlement' } })
			});
		vi.stubGlobal('fetch', fetchMock);

		const checkout: any = await createMidtransCheckout({ productType: 'subscription', billingPeriod: 'monthly' });
		expect(checkout.snapToken).toBe('snap-xyz');
		expect((fetchMock.mock.calls[0]?.[1] as any)?.method).toBe('POST');

		const rec = await reconcilePendingOrder('ORD-99');
		expect(rec.reconciled).toBe(true);
		expect(rec.status).toBe('settlement');
	});

	it('surfaces clean error message when Midtrans checkout fails', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn().mockResolvedValueOnce({
				ok: false,
				status: 400,
				text: async () => JSON.stringify({ message: 'Paket langganan tidak valid.' })
			})
		);

		await expect(createMidtransCheckout({ productType: 'topup', packageCode: 'invalid' })).rejects.toThrow(
			'Paket langganan tidak valid.'
		);
	});
});
