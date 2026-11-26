import type {
	AdminAuditLogsResponse,
	GovernanceOwnersListResponse
} from './penangguhan-akun.types';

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

export async function fetchOwnersByStatus(
	status: 'active' | 'suspended',
	limit = 100
): Promise<GovernanceOwnersListResponse> {
	const params = new URLSearchParams({ status, limit: String(limit) });
	const res = await fetch(`/api/admin/owners?${params.toString()}`, {
		method: 'GET',
		headers: { Accept: 'application/json' },
		credentials: 'include'
	});
	if (!res.ok) throw new Error(await readApiError(res, 'Gagal memuat daftar tenant owner.'));
	const json = await res.json();
	return (json?.data?.items ? json.data : json) as GovernanceOwnersListResponse;
}

export async function suspendOwnerAccount(ownerId: string, reason: string): Promise<string> {
	const res = await fetch(`/api/admin/owners/${encodeURIComponent(ownerId)}/suspend`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		credentials: 'include',
		body: JSON.stringify({ reason })
	});
	if (!res.ok) throw new Error(await readApiError(res, 'Gagal menangguhkan akun tenant.'));
	const json = await res.json();
	return json?.message || 'Akun tenant berhasil ditangguhkan.';
}

export async function unsuspendOwnerAccount(ownerId: string, reason: string): Promise<string> {
	const res = await fetch(`/api/admin/owners/${encodeURIComponent(ownerId)}/unsuspend`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		credentials: 'include',
		body: JSON.stringify({ reason })
	});
	if (!res.ok) throw new Error(await readApiError(res, 'Gagal mengaktifkan kembali akun tenant.'));
	const json = await res.json();
	return json?.message || 'Akun tenant berhasil diaktifkan kembali.';
}

export async function fetchAdminAuditLogs(query: {
	action?: string;
	search?: string;
	page?: number;
	limit?: number;
} = {}): Promise<AdminAuditLogsResponse> {
	const params = new URLSearchParams();
	if (query.action && query.action !== 'all') params.set('action', query.action);
	if (query.search?.trim()) params.set('search', query.search.trim());
	if (query.page) params.set('page', String(query.page));
	if (query.limit) params.set('limit', String(query.limit));

	const qs = params.toString();
	const url = qs ? `/api/admin/audit-logs?${qs}` : '/api/admin/audit-logs';
	const res = await fetch(url, {
		method: 'GET',
		headers: { Accept: 'application/json' },
		credentials: 'include'
	});
	if (!res.ok) throw new Error(await readApiError(res, 'Gagal memuat riwayat audit trail Admin.'));
	const json = await res.json();
	return (json?.data?.items ? json.data : json) as AdminAuditLogsResponse;
}
