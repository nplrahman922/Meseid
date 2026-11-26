import type {
	AdminAlertSeverity,
	AdminAlertsResponse,
	AdminAlertStatus,
	AdminChannelsHealthResponse,
	AdminSystemLogsResponse,
	ModerationCategory,
	ModerationLexiconsResponse
} from './log-error.types';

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

export async function fetchAdminAlerts(query: {
	status?: string;
	severity?: string;
	limit?: number;
} = {}): Promise<AdminAlertsResponse> {
	const params = new URLSearchParams();
	if (query.status && query.status !== 'all') params.set('status', query.status);
	if (query.severity && query.severity !== 'all') params.set('severity', query.severity);
	if (query.limit) params.set('limit', String(query.limit));

	const qs = params.toString();
	const url = qs ? `/api/admin/ops/alerts?${qs}` : '/api/admin/ops/alerts';
	const res = await fetch(url, {
		method: 'GET',
		headers: { Accept: 'application/json' },
		credentials: 'include'
	});
	if (!res.ok) throw new Error(await readApiError(res, 'Gagal memuat daftar alert.'));
	const json = await res.json();
	return (json?.data?.items ? json.data : json) as AdminAlertsResponse;
}

export async function createAdminAlert(body: {
	severity: AdminAlertSeverity;
	title: string;
	description: string;
}): Promise<string> {
	const res = await fetch('/api/admin/ops/alerts', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		credentials: 'include',
		body: JSON.stringify(body)
	});
	if (!res.ok) throw new Error(await readApiError(res, 'Gagal mencatat alert insiden.'));
	const json = await res.json();
	return json?.message || 'Alert insiden berhasil dicatat.';
}

export async function updateAdminAlertStatus(
	alertId: string,
	status: AdminAlertStatus,
	reason?: string
): Promise<string> {
	const res = await fetch(`/api/admin/ops/alerts/${encodeURIComponent(alertId)}`, {
		method: 'PATCH',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		credentials: 'include',
		body: JSON.stringify({ status, reason })
	});
	if (!res.ok) throw new Error(await readApiError(res, 'Gagal memperbarui status alert.'));
	const json = await res.json();
	return json?.message || 'Status alert berhasil diperbarui.';
}

export async function fetchAdminSystemLogs(query: {
	level?: string;
	component?: string;
	search?: string;
	limit?: number;
} = {}): Promise<AdminSystemLogsResponse> {
	const params = new URLSearchParams();
	if (query.level && query.level !== 'all') params.set('level', query.level);
	if (query.component && query.component !== 'all') params.set('component', query.component);
	if (query.search?.trim()) params.set('search', query.search.trim());
	if (query.limit) params.set('limit', String(query.limit));

	const qs = params.toString();
	const url = qs ? `/api/admin/ops/logs?${qs}` : '/api/admin/ops/logs';
	const res = await fetch(url, {
		method: 'GET',
		headers: { Accept: 'application/json' },
		credentials: 'include'
	});
	if (!res.ok) throw new Error(await readApiError(res, 'Gagal memuat log sistem.'));
	const json = await res.json();
	return (json?.data?.items ? json.data : json) as AdminSystemLogsResponse;
}

export async function purgeOldSystemLogs(retentionDays = 30): Promise<string> {
	const res = await fetch('/api/admin/ops/logs/purge', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		credentials: 'include',
		body: JSON.stringify({ retentionDays })
	});
	if (!res.ok) throw new Error(await readApiError(res, 'Gagal membersihkan log lama.'));
	const json = await res.json();
	return json?.message || 'Pembersihan log lama selesai.';
}

export async function fetchAdminChannelsHealth(): Promise<AdminChannelsHealthResponse> {
	const res = await fetch('/api/admin/ops/channels-health', {
		method: 'GET',
		headers: { Accept: 'application/json' },
		credentials: 'include'
	});
	if (!res.ok) throw new Error(await readApiError(res, 'Gagal memuat kesehatan kanal bot.'));
	const json = await res.json();
	return (json?.data?.items ? json.data : json) as AdminChannelsHealthResponse;
}

export async function resetStaleChannel(
	ownerId: string,
	channelType: 'whatsapp' | 'telegram' | 'google',
	connectionId?: string
): Promise<string> {
	const res = await fetch(`/api/admin/ops/channels/${encodeURIComponent(ownerId)}/reset-stale`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		credentials: 'include',
		body: JSON.stringify({ channelType, connectionId })
	});
	if (!res.ok) throw new Error(await readApiError(res, 'Gagal mereset status kanal.'));
	const json = await res.json();
	return json?.message || 'Status kanal berhasil direset.';
}

export async function fetchModerationLexicons(query: {
	category?: string;
	is_active?: string;
} = {}): Promise<ModerationLexiconsResponse> {
	const params = new URLSearchParams();
	if (query.category && query.category !== 'all') params.set('category', query.category);
	if (query.is_active && query.is_active !== 'all') params.set('is_active', query.is_active);

	const qs = params.toString();
	const url = qs ? `/api/admin/moderation/lexicons?${qs}` : '/api/admin/moderation/lexicons';
	const res = await fetch(url, {
		method: 'GET',
		headers: { Accept: 'application/json' },
		credentials: 'include'
	});
	if (!res.ok) throw new Error(await readApiError(res, 'Gagal memuat kamus moderasi.'));
	const json = await res.json();
	return (json?.data?.lexicons ? json.data : json) as ModerationLexiconsResponse;
}

export async function upsertModerationLexicon(body: {
	term: string;
	category: ModerationCategory;
	is_active?: boolean;
	requires_ai_check?: boolean;
	notes?: string;
}): Promise<string> {
	const res = await fetch('/api/admin/moderation/lexicons', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		credentials: 'include',
		body: JSON.stringify(body)
	});
	if (!res.ok) throw new Error(await readApiError(res, 'Gagal menyimpan kata moderasi.'));
	const json = await res.json();
	return json?.message || 'Kata kamus moderasi berhasil disimpan.';
}

export async function toggleModerationLexicon(id: string, is_active: boolean): Promise<string> {
	const res = await fetch(`/api/admin/moderation/lexicons/${encodeURIComponent(id)}/toggle`, {
		method: 'PATCH',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		credentials: 'include',
		body: JSON.stringify({ is_active })
	});
	if (!res.ok) throw new Error(await readApiError(res, 'Gagal mengubah status kata moderasi.'));
	const json = await res.json();
	return json?.message || 'Status kata moderasi diperbarui.';
}

export async function deleteModerationLexicon(id: string): Promise<string> {
	const res = await fetch(`/api/admin/moderation/lexicons/${encodeURIComponent(id)}`, {
		method: 'DELETE',
		headers: { Accept: 'application/json' },
		credentials: 'include'
	});
	if (!res.ok) throw new Error(await readApiError(res, 'Gagal menghapus kata moderasi.'));
	const json = await res.json();
	return json?.message || 'Kata kamus moderasi dihapus.';
}
