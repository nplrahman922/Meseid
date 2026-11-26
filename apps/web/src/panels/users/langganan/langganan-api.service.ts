import { sanitizeUserErrorMessage } from '../../../lib/errorMessage';
import type {
	BillingPackagesData,
	BillingSummaryData,
	CheckoutSessionResult,
	CreditLedgerItem,
	PaymentHistoryItem
} from './langganan.types';

async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
	const res = await fetch(url, {
		credentials: 'include',
		headers: {
			Accept: 'application/json',
			...(init?.body ? { 'Content-Type': 'application/json' } : {}),
			...(init?.headers || {})
		},
		...init
	});
	const text = await res.text();
	let parsed: any = {};
	try {
		parsed = text ? JSON.parse(text) : {};
	} catch {
		parsed = {};
	}
	if (!res.ok) {
		throw new Error(
			sanitizeUserErrorMessage(
				parsed?.message || parsed?.error || text,
				'Gagal memuat layanan penagihan.',
				res.status
			)
		);
	}
	return parsed.data as T;
}

export function fetchBillingSummary(): Promise<BillingSummaryData> {
	return apiJson<BillingSummaryData>('/api/billing/summary');
}

export function fetchBillingPackages(): Promise<BillingPackagesData> {
	return apiJson<BillingPackagesData>('/api/billing/packages');
}

export function fetchPaymentHistory(limit = 30): Promise<PaymentHistoryItem[]> {
	return apiJson<PaymentHistoryItem[]>(`/api/billing/history?limit=${limit}`);
}

export function fetchCreditLedger(limit = 40): Promise<CreditLedgerItem[]> {
	return apiJson<CreditLedgerItem[]>(`/api/billing/ledger?limit=${limit}`);
}

export function createMidtransCheckout(payload: {
	productType: 'subscription' | 'topup';
	billingPeriod?: 'monthly' | 'yearly';
	packageCode?: string;
}): Promise<CheckoutSessionResult> {
	return apiJson<CheckoutSessionResult>('/api/billing/checkout', {
		method: 'POST',
		body: JSON.stringify(payload)
	});
}

export function reconcilePendingOrder(orderId?: string): Promise<{
	reconciled: boolean;
	orderId?: string;
	status: string;
}> {
	return apiJson('/api/billing/reconcile', {
		method: 'POST',
		body: JSON.stringify(orderId ? { orderId } : {})
	});
}
