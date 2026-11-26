import type { AdminOverviewPayload, AdminOverviewPeriodKey } from './ringkasan.types';

/**
 * Mengambil seluruh data ringkasan operasional Admin (metadata-only) dari GET /api/admin/overview.
 */
export async function fetchAdminOverview(
	period: AdminOverviewPeriodKey = 'today'
): Promise<AdminOverviewPayload> {
	const url = `/api/admin/overview?period=${encodeURIComponent(period)}`;
	const res = await fetch(url, {
		method: 'GET',
		headers: { Accept: 'application/json' },
		credentials: 'include'
	});

	if (!res.ok) {
		if (res.status === 401 || res.status === 403) {
			throw new Error('Sesi Admin tidak valid atau akses ditolak. Silakan login ulang.');
		}
		throw new Error('Gagal memuat ringkasan operasional Admin dari server.');
	}

	const json = await res.json();
	const payload = json?.data?.stats ? json.data : json;
	if (!payload?.stats || !payload?.services) {
		throw new Error('Format respons ringkasan Admin tidak lengkap.');
	}
	return payload as AdminOverviewPayload;
}

export function formatIdr(value: number): string {
	const num = Number.isFinite(value) ? value : 0;
	return new Intl.NumberFormat('id-ID', {
		style: 'currency',
		currency: 'IDR',
		maximumFractionDigits: 0
	}).format(num);
}

export function formatUsd(value: number, digits = 4): string {
	const num = Number.isFinite(value) ? value : 0;
	return `$${num.toLocaleString('en-US', {
		minimumFractionDigits: digits,
		maximumFractionDigits: digits
	})}`;
}

export function formatCompactNumber(value: number): string {
	const num = Number.isFinite(value) ? value : 0;
	if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(2)} jt`;
	if (num >= 1_000) return `${(num / 1_000).toFixed(1)} rb`;
	return num.toLocaleString('id-ID');
}

export function formatSyncTime(iso?: string | null): string {
	if (!iso) return 'Belum pernah sync';
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return '—';
	return new Intl.DateTimeFormat('id-ID', {
		day: '2-digit',
		month: 'short',
		hour: '2-digit',
		minute: '2-digit',
		timeZone: 'Asia/Jakarta'
	}).format(d) + ' WIB';
}
