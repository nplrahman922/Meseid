import { sanitizeUserErrorMessage } from '../../../lib/errorMessage';
import type {
	AccountOption,
	FinanceReportsData,
	FixedAssetRecord,
	JournalRecord,
	SubledgerRecord,
	TaxSummaryData,
} from './keuangan.types';

async function parseJson<T>(res: Response, fallbackMsg: string): Promise<T> {
	const json = await res.json().catch(() => null);
	const isOkPayload = Boolean(
		res.ok && json && !json.error && (json.status === 'ok' || json.success === true || 'data' in json)
	);
	if (!isOkPayload) {
		const rawErr = json?.error?.message || json?.message || '';
		throw new Error(sanitizeUserErrorMessage(rawErr, fallbackMsg, res.status));
	}
	return (json.data !== undefined ? json.data : json) as T;
}

export async function fetchAccounts(): Promise<AccountOption[]> {
	const res = await fetch('/api/owner/keuangan/accounts?activeOnly=true', {
		credentials: 'include',
		headers: { Accept: 'application/json' },
	});
	return parseJson<AccountOption[]>(res, 'Gagal memuat daftar akun COA');
}

export async function fetchJournals(filter: {
	from?: string;
	to?: string;
	q?: string;
	limit?: number;
} = {}): Promise<{ items: JournalRecord[] }> {
	const params = new URLSearchParams();
	if (filter.from) params.set('from', filter.from);
	if (filter.to) params.set('to', filter.to);
	if (filter.q) params.set('q', filter.q);
	if (filter.limit) params.set('limit', String(filter.limit));

	const qs = params.toString();
	const res = await fetch(`/api/owner/keuangan/journals${qs ? `?${qs}` : ''}`, {
		credentials: 'include',
		headers: { Accept: 'application/json' },
	});
	return parseJson<{ items: JournalRecord[] }>(res, 'Gagal memuat Jurnal Umum');
}

export async function createJournal(payload: {
	txDate: string;
	description: string;
	source?: 'manual' | 'text' | 'ocr';
	channel?: 'dashboard';
	lines: Array<{
		accountCode?: string;
		accountId?: string;
		debit: number;
		credit: number;
		partyName?: string;
		partyType?: 'customer' | 'supplier';
		dueDate?: string;
	}>;
}): Promise<any> {
	const res = await fetch('/api/owner/keuangan/journals', {
		method: 'POST',
		credentials: 'include',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		body: JSON.stringify({ ...payload, source: 'manual', channel: 'dashboard' }),
	});
	return parseJson(res, 'Gagal mencatat transaksi jurnal');
}

export async function updateJournal(
	id: string,
	payload: {
		txDate?: string;
		description?: string;
		reason?: string;
		lines: Array<{
			accountCode?: string;
			accountId?: string;
			debit: number;
			credit: number;
			partyName?: string;
			partyType?: 'customer' | 'supplier';
			dueDate?: string;
		}>;
	}
): Promise<any> {
	const res = await fetch(`/api/owner/keuangan/journals/${encodeURIComponent(id)}`, {
		method: 'PUT',
		credentials: 'include',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		body: JSON.stringify({ ...payload, channel: 'dashboard' }),
	});
	return parseJson(res, 'Gagal memperbarui jurnal');
}

export async function deleteJournal(id: string, reason = 'Dibatalkan melalui Dashboard'): Promise<any> {
	const res = await fetch(
		`/api/owner/keuangan/journals/${encodeURIComponent(id)}?reason=${encodeURIComponent(reason)}`,
		{
			method: 'DELETE',
			credentials: 'include',
			headers: { Accept: 'application/json' },
		}
	);
	return parseJson(res, 'Gagal membalik / membatalkan jurnal');
}

export async function verifyEvidence(
	evidenceId: string,
	verificationStatus: 'verified_by_owner' | 'matched'
): Promise<any> {
	const res = await fetch(`/api/owner/keuangan/evidences/${encodeURIComponent(evidenceId)}/verify`, {
		method: 'PATCH',
		credentials: 'include',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		body: JSON.stringify({ verificationStatus }),
	});
	return parseJson(res, 'Gagal memverifikasi bukti transaksi');
}

export async function fetchSubledger(filter: {
	partyType?: 'customer' | 'supplier';
	q?: string;
} = {}): Promise<{ items: SubledgerRecord[] }> {
	const params = new URLSearchParams();
	if (filter.partyType) params.set('partyType', filter.partyType);
	if (filter.q) params.set('q', filter.q);
	const qs = params.toString();
	const res = await fetch(`/api/owner/keuangan/subledger${qs ? `?${qs}` : ''}`, {
		credentials: 'include',
		headers: { Accept: 'application/json' },
	});
	return parseJson(res, 'Gagal memuat daftar Utang/Piutang');
}

export async function settleSubledger(payload: {
	subledgerId: string;
	amount?: number;
	dueDate?: string | null;
	txDate?: string;
	notes?: string;
}): Promise<any> {
	const res = await fetch('/api/owner/keuangan/subledger/settle', {
		method: 'POST',
		credentials: 'include',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		body: JSON.stringify({ ...payload, channel: 'dashboard' }),
	});
	return parseJson(res, 'Gagal memperbarui / melunasi utang piutang');
}

export async function fetchAssets(asOf?: string): Promise<{ items: FixedAssetRecord[] }> {
	const qs = asOf ? `?asOf=${encodeURIComponent(asOf)}` : '';
	const res = await fetch(`/api/owner/keuangan/assets${qs}`, {
		credentials: 'include',
		headers: { Accept: 'application/json' },
	});
	return parseJson(res, 'Gagal memuat daftar aset tetap');
}

export async function upsertAsset(payload: {
	assetId?: string;
	assetName?: string;
	category?: string;
	acquisitionDate?: string;
	acquisitionCost?: number;
	residualValue?: number;
	usefulLifeMonths?: number;
	createPurchaseJournal?: boolean;
	paymentMode?: 'cash' | 'credit';
}): Promise<any> {
	const res = await fetch('/api/owner/keuangan/assets', {
		method: 'POST',
		credentials: 'include',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		body: JSON.stringify({ ...payload, channel: 'dashboard' }),
	});
	return parseJson(res, 'Gagal menyimpan aset tetap');
}

export async function fetchFinanceReports(from?: string, to?: string): Promise<FinanceReportsData> {
	const params = new URLSearchParams();
	if (from) params.set('from', from);
	if (to) params.set('to', to);
	params.set('type', 'all');
	const res = await fetch(`/api/owner/keuangan/reports?${params.toString()}`, {
		credentials: 'include',
		headers: { Accept: 'application/json' },
	});
	return parseJson<FinanceReportsData>(res, 'Gagal memuat laporan keuangan');
}

export async function fetchTaxSummary(taxYear?: number): Promise<TaxSummaryData> {
	const qs = taxYear ? `?taxYear=${taxYear}` : '';
	const res = await fetch(`/api/owner/keuangan/tax-summary${qs}`, {
		credentials: 'include',
		headers: { Accept: 'application/json' },
	});
	return parseJson<TaxSummaryData>(res, 'Gagal memuat Helper SPT PP 55');
}

export async function updateTaxNtpn(payload: {
	taxYear: number;
	monthNo: number;
	paymentStatus: 'unpaid' | 'paid' | 'exempt_under_500m';
	ntpnCode?: string | null;
	paidAmount?: number | null;
	paidAt?: string | null;
}): Promise<any> {
	const res = await fetch('/api/owner/keuangan/tax-ntpn', {
		method: 'PATCH',
		credentials: 'include',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		body: JSON.stringify(payload),
	});
	return parseJson(res, 'Gagal memperbarui NTPN pajak');
}
