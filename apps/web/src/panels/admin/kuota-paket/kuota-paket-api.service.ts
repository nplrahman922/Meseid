import type {
	AdminFxAndPricingPayload,
	AdminPaymentsListResponse,
	FreeQuotaPolicyItem,
	UpsertFreePolicyPayload
} from './kuota-paket.types';

async function readApiError(res: Response, fallback: string): Promise<string> {
	if (res.status === 401 || res.status === 403) {
		return 'Sesi Admin tidak valid atau akses ditolak. Silakan login ulang.';
	}
	try {
		const json = await res.json();
		if (typeof json?.message === 'string' && json.message.trim()) return json.message;
		if (typeof json?.error?.message === 'string' && json.error.message.trim()) {
			return json.error.message;
		}
	} catch {
		// ignore
	}
	return fallback;
}

export async function fetchFxAndPricing(): Promise<AdminFxAndPricingPayload> {
	const res = await fetch('/api/admin/billing/fx-status', {
		method: 'GET',
		headers: { Accept: 'application/json' },
		credentials: 'include'
	});
	if (!res.ok) throw new Error(await readApiError(res, 'Gagal memuat kurs FX & daftar paket.'));
	const json = await res.json();
	const payload = json?.data?.fx ? json.data : json;
	return payload as AdminFxAndPricingPayload;
}

export async function updatePlanPrice(
	id: string,
	body: {
		basePriceUsd?: number;
		monthlyCreditUsd?: number;
		manualPriceIdr?: number | null;
		reason?: string;
	}
): Promise<string> {
	const res = await fetch(`/api/admin/billing/plan-prices/${encodeURIComponent(id)}`, {
		method: 'PUT',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		credentials: 'include',
		body: JSON.stringify(body)
	});
	if (!res.ok) throw new Error(await readApiError(res, 'Gagal menyimpan harga paket langganan.'));
	const json = await res.json();
	return json?.message || 'Harga paket berhasil diperbarui.';
}

export async function resetPlanPriceAuto(id: string): Promise<string> {
	const res = await fetch(`/api/admin/billing/plan-prices/${encodeURIComponent(id)}/reset-auto`, {
		method: 'POST',
		headers: { Accept: 'application/json' },
		credentials: 'include'
	});
	if (!res.ok) throw new Error(await readApiError(res, 'Gagal mereset harga paket ke otomatis.'));
	const json = await res.json();
	return json?.message || 'Harga paket dikembalikan ke mode otomatis FX Oracle.';
}

export async function updateTopupPackage(
	id: string,
	body: {
		displayName?: string;
		basePriceUsd?: number;
		creditUsdAmount?: number;
		manualPriceIdr?: number | null;
		durationDays?: number;
		isActive?: boolean;
		reason?: string;
	}
): Promise<string> {
	const res = await fetch(`/api/admin/billing/topup-packages/${encodeURIComponent(id)}`, {
		method: 'PUT',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		credentials: 'include',
		body: JSON.stringify(body)
	});
	if (!res.ok) throw new Error(await readApiError(res, 'Gagal menyimpan paket top-up.'));
	const json = await res.json();
	return json?.message || 'Harga paket top-up berhasil diperbarui.';
}

export async function resetTopupPackageAuto(id: string): Promise<string> {
	const res = await fetch(
		`/api/admin/billing/topup-packages/${encodeURIComponent(id)}/reset-auto`,
		{
			method: 'POST',
			headers: { Accept: 'application/json' },
			credentials: 'include'
		}
	);
	if (!res.ok) throw new Error(await readApiError(res, 'Gagal mereset paket top-up ke otomatis.'));
	const json = await res.json();
	return json?.message || 'Harga paket top-up dikembalikan ke mode otomatis FX Oracle.';
}

export async function resetAllPricingAuto(): Promise<string> {
	const res = await fetch('/api/admin/billing/pricing/reset-all-auto', {
		method: 'POST',
		headers: { Accept: 'application/json' },
		credentials: 'include'
	});
	if (!res.ok) throw new Error(await readApiError(res, 'Gagal mereset seluruh harga ke otomatis.'));
	const json = await res.json();
	return json?.message || 'Seluruh harga direset ke mode otomatis FX Oracle.';
}

export async function fetchFreePolicies(): Promise<FreeQuotaPolicyItem[]> {
	const res = await fetch('/api/admin/billing/free-policies', {
		method: 'GET',
		headers: { Accept: 'application/json' },
		credentials: 'include'
	});
	if (!res.ok) throw new Error(await readApiError(res, 'Gagal memuat kebijakan kuota Free.'));
	const json = await res.json();
	return Array.isArray(json?.data) ? (json.data as FreeQuotaPolicyItem[]) : [];
}

export async function saveFreePolicy(payload: UpsertFreePolicyPayload): Promise<string> {
	const res = await fetch('/api/admin/billing/free-policies', {
		method: 'PUT',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		credentials: 'include',
		body: JSON.stringify(payload)
	});
	if (!res.ok) throw new Error(await readApiError(res, 'Gagal menyimpan kebijakan kuota Free.'));
	const json = await res.json();
	return json?.message || 'Kebijakan kuota Free berhasil disimpan.';
}

export async function fetchAdminPayments(query: {
	status?: string;
	productType?: string;
	search?: string;
	page?: number;
	limit?: number;
} = {}): Promise<AdminPaymentsListResponse> {
	const params = new URLSearchParams();
	if (query.status && query.status !== 'all') params.set('status', query.status);
	if (query.productType && query.productType !== 'all') params.set('productType', query.productType);
	if (query.search?.trim()) params.set('search', query.search.trim());
	if (query.page) params.set('page', String(query.page));
	if (query.limit) params.set('limit', String(query.limit));

	const qs = params.toString();
	const url = qs ? `/api/admin/billing/payments?${qs}` : '/api/admin/billing/payments';
	const res = await fetch(url, {
		method: 'GET',
		headers: { Accept: 'application/json' },
		credentials: 'include'
	});
	if (!res.ok) throw new Error(await readApiError(res, 'Gagal memuat transaksi Midtrans.'));
	const json = await res.json();
	const payload = json?.data?.items ? json.data : json;
	return payload as AdminPaymentsListResponse;
}

export async function reconcileAdminPayment(orderId: string): Promise<string> {
	const res = await fetch(
		`/api/admin/billing/payments/${encodeURIComponent(orderId)}/reconcile`,
		{
			method: 'POST',
			headers: { Accept: 'application/json' },
			credentials: 'include'
		}
	);
	if (!res.ok) throw new Error(await readApiError(res, 'Gagal menyinkronkan order ke Midtrans.'));
	const json = await res.json();
	return json?.message || 'Sinkronisasi Midtrans selesai.';
}
