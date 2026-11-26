import type {
	AdminProviderCreditsResponse,
	AdminTokenAnalyticsPayload,
	AdminTokenAnalyticsQuery
} from './token-biaya.types';

export async function fetchAdminTokenAnalytics(
	query: AdminTokenAnalyticsQuery = {}
): Promise<AdminTokenAnalyticsPayload> {
	const params = new URLSearchParams();
	if (query.period) params.set('period', query.period);
	if (query.period === 'custom' && query.from && query.to) {
		params.set('from', query.from);
		params.set('to', query.to);
	}
	if (query.feature && query.feature !== 'all') params.set('feature', query.feature);
	if (query.billingMode && query.billingMode !== 'all') {
		params.set('billingMode', query.billingMode);
	}

	const qs = params.toString();
	const url = qs ? `/api/admin/telemetry/tokens?${qs}` : '/api/admin/telemetry/tokens';
	const res = await fetch(url, {
		method: 'GET',
		headers: { Accept: 'application/json' },
		credentials: 'include'
	});

	if (!res.ok) {
		if (res.status === 401 || res.status === 403) {
			throw new Error('Sesi Admin tidak valid atau akses ditolak. Silakan login ulang.');
		}
		throw new Error('Gagal memuat analitik token & biaya AI dari server.');
	}

	const json = await res.json();
	const payload = json?.data?.summary ? json.data : json;
	if (!payload?.summary || !payload?.reconciliation || !Array.isArray(payload?.models)) {
		throw new Error('Format respons analitik token & biaya tidak lengkap.');
	}
	return payload as AdminTokenAnalyticsPayload;
}

export async function fetchAdminProviderCredits(): Promise<AdminProviderCreditsResponse> {
	const res = await fetch('/api/admin/telemetry/provider-credits', {
		method: 'GET',
		headers: { Accept: 'application/json' },
		credentials: 'include'
	});
	if (!res.ok) {
		if (res.status === 401 || res.status === 403) {
			throw new Error('Sesi Admin tidak valid atau akses ditolak.');
		}
		throw new Error('Gagal memeriksa saldo kredit live provider AI.');
	}
	const json = await res.json();
	const payload = json?.data?.providers ? json.data : json;
	return payload as AdminProviderCreditsResponse;
}

const FEATURE_LABELS: Record<string, string> = {
	all: 'Semua Fitur',
	chat: 'Chat Utama',
	guardrail: 'Guardrail',
	behavior: 'Behavior / Profil',
	ocr: 'OCR Dokumen',
	report: 'Laporan',
	audio: 'Transkripsi Audio',
	moderation: 'Moderasi',
	simulate: 'Simulasi',
	translate: 'Terjemahan'
};

export function getFeatureLabel(feature: string): string {
	return FEATURE_LABELS[feature] || feature;
}

export function formatShortDayLabel(yyyyMmDd: string): string {
	const parts = yyyyMmDd.split('-');
	if (parts.length !== 3) return yyyyMmDd;
	const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
	const mIdx = Number(parts[1]) - 1;
	return `${parts[2]} ${months[mIdx] || parts[1]}`;
}
