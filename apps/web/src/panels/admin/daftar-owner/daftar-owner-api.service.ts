import type {
	AdminOwnerDetailPayload,
	AdminOwnerPlanTier,
	GrantOwnerCreditInput,
	ListAdminOwnersQuery,
	ListAdminOwnersResult,
	SetOwnerProModeInput
} from './daftar-owner.types';

async function parseErrorMessage(res: Response, fallback: string): Promise<string> {
	if (res.status === 401 || res.status === 403) {
		return 'Sesi Admin tidak valid atau akses ditolak. Silakan login ulang.';
	}
	try {
		const json = await res.json();
		if (typeof json?.message === 'string' && json.message.trim()) {
			return json.message;
		}
		if (typeof json?.error?.message === 'string' && json.error.message.trim()) {
			return json.error.message;
		}
	} catch {
		// ignore JSON parse failure
	}
	return fallback;
}

export async function fetchAdminOwners(
	query: ListAdminOwnersQuery = {}
): Promise<ListAdminOwnersResult> {
	const params = new URLSearchParams();
	if (query.search?.trim()) params.set('search', query.search.trim());
	if (query.status && query.status !== 'all') params.set('status', query.status);
	if (query.plan && query.plan !== 'all') params.set('plan', query.plan);
	if (query.sort) params.set('sort', query.sort);
	if (query.page) params.set('page', String(query.page));
	if (query.limit) params.set('limit', String(query.limit));

	const qs = params.toString();
	const url = qs ? `/api/admin/owners?${qs}` : '/api/admin/owners';
	const res = await fetch(url, {
		method: 'GET',
		headers: { Accept: 'application/json' },
		credentials: 'include'
	});

	if (!res.ok) {
		throw new Error(await parseErrorMessage(res, 'Gagal memuat daftar owner dari server.'));
	}

	const json = await res.json();
	const payload = json?.data?.items ? json.data : json;
	if (!Array.isArray(payload?.items) || !payload?.pagination || !payload?.summary) {
		throw new Error('Format respons daftar owner tidak lengkap.');
	}
	return payload as ListAdminOwnersResult;
}

export async function fetchAdminOwnerDetail(ownerId: string): Promise<AdminOwnerDetailPayload> {
	const url = `/api/admin/owners/${encodeURIComponent(ownerId)}`;
	const res = await fetch(url, {
		method: 'GET',
		headers: { Accept: 'application/json' },
		credentials: 'include'
	});

	if (!res.ok) {
		throw new Error(await parseErrorMessage(res, 'Gagal memuat detail metadata owner.'));
	}

	const json = await res.json();
	const payload = json?.data?.owner ? json.data : json;
	if (!payload?.owner || !payload?.wallet || !payload?.subscription) {
		throw new Error('Format respons detail owner tidak lengkap.');
	}
	return payload as AdminOwnerDetailPayload;
}

export async function grantOwnerCreditUsd(
	input: GrantOwnerCreditInput
): Promise<{ message: string; data: unknown }> {
	const res = await fetch('/api/admin/billing/grant-credit', {
		method: 'POST',
		headers: {
			'Content-Type': 'application/json',
			Accept: 'application/json'
		},
		credentials: 'include',
		body: JSON.stringify(input)
	});

	if (!res.ok) {
		throw new Error(await parseErrorMessage(res, 'Gagal memberikan kredit AI USD ke owner.'));
	}

	const json = await res.json();
	return {
		message: json?.message || 'Kredit AI USD berhasil diberikan.',
		data: json?.data ?? json
	};
}

export async function setOwnerProMode(
	input: SetOwnerProModeInput
): Promise<{ message: string; data: unknown }> {
	const res = await fetch('/api/admin/billing/pro-mode', {
		method: 'PUT',
		headers: {
			'Content-Type': 'application/json',
			Accept: 'application/json'
		},
		credentials: 'include',
		body: JSON.stringify(input)
	});

	if (!res.ok) {
		throw new Error(await parseErrorMessage(res, 'Gagal mengubah mode Pro owner.'));
	}

	const json = await res.json();
	return {
		message: json?.message || 'Mode Pro owner berhasil diperbarui.',
		data: json?.data ?? json
	};
}

export function formatShortDate(iso?: string | null): string {
	if (!iso) return '—';
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return '—';
	return new Intl.DateTimeFormat('id-ID', {
		day: '2-digit',
		month: 'short',
		year: 'numeric',
		timeZone: 'Asia/Jakarta'
	}).format(d);
}

export function formatDateTimeWib(iso?: string | null): string {
	if (!iso) return '—';
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return '—';
	return (
		new Intl.DateTimeFormat('id-ID', {
			day: '2-digit',
			month: 'short',
			year: 'numeric',
			hour: '2-digit',
			minute: '2-digit',
			timeZone: 'Asia/Jakarta'
		}).format(d) + ' WIB'
	);
}

export function getPlanBadgeMeta(tier: AdminOwnerPlanTier): {
	label: string;
	classes: string;
} {
	switch (tier) {
		case 'pro_unlimited':
			return {
				label: 'Pro Unlimited',
				classes: 'bg-[#E8F9E6] text-[#0E6B2B] border-[#1ED10E]/40'
			};
		case 'pro_saldo':
			return {
				label: 'Pro Saldo',
				classes: 'bg-emerald-50 text-emerald-700 border-emerald-200'
			};
		default:
			return {
				label: 'Gratis',
				classes: 'bg-[#F3F4F6] text-[#4B5563] border-[#E5E7EB]'
			};
	}
}
