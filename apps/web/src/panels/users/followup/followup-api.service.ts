import type {
	FollowupInterval,
	FollowupLeadStatus,
	ProactiveFollowupConfig,
	ProactiveFollowupLead,
	ProactiveFollowupStats
} from './followup.types';

async function parseErr(res: Response, fallback: string): Promise<string> {
	try {
		const json = await res.json();
		if (typeof json?.message === 'string' && json.message.trim()) return json.message;
	} catch {
		// ignore
	}
	return fallback;
}

export async function fetchFollowupOverview(options?: {
	status?: FollowupLeadStatus | 'all';
	search?: string;
}): Promise<{
	config: ProactiveFollowupConfig;
	stats: ProactiveFollowupStats;
	leads: ProactiveFollowupLead[];
}> {
	const qs = new URLSearchParams();
	if (options?.status && options.status !== 'all') qs.set('status', options.status);
	if (options?.search?.trim()) qs.set('search', options.search.trim());
	const suffix = qs.toString() ? `?${qs.toString()}` : '';

	const res = await fetch(`/api/owner/followup/overview${suffix}`, {
		method: 'GET',
		headers: { Accept: 'application/json' },
		credentials: 'include',
		cache: 'no-store'
	});
	if (!res.ok) throw new Error(await parseErr(res, 'Gagal memuat data Prospek & Follow-Up.'));
	const json = await res.json();
	return {
		config: json.config as ProactiveFollowupConfig,
		stats: json.stats as ProactiveFollowupStats,
		leads: (json.leads || []) as ProactiveFollowupLead[]
	};
}

export async function updateFollowupConfig(
	patch: Partial<ProactiveFollowupConfig>
): Promise<ProactiveFollowupConfig> {
	const res = await fetch('/api/owner/followup/config', {
		method: 'PUT',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		credentials: 'include',
		body: JSON.stringify(patch)
	});
	if (!res.ok) throw new Error(await parseErr(res, 'Gagal menyimpan pengaturan follow-up.'));
	const json = await res.json();
	return json.config as ProactiveFollowupConfig;
}

export async function triggerManualFollowupScan(): Promise<{
	scannedCandidates: number;
	createdCount: number;
	skippedNotPotential: number;
}> {
	const res = await fetch('/api/owner/followup/scan', {
		method: 'POST',
		headers: { Accept: 'application/json' },
		credentials: 'include'
	});
	if (!res.ok) throw new Error(await parseErr(res, 'Gagal memindai prospek pelanggan.'));
	const json = await res.json();
	return {
		scannedCandidates: Number(json.scannedCandidates ?? 0),
		createdCount: Number(json.createdCount ?? 0),
		skippedNotPotential: Number(json.skippedNotPotential ?? 0)
	};
}

export async function approveFollowupLead(
	leadId: string,
	interval: FollowupInterval,
	draftMessage?: string | null
): Promise<ProactiveFollowupLead> {
	const res = await fetch(`/api/owner/followup/leads/${encodeURIComponent(leadId)}/approve`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		credentials: 'include',
		body: JSON.stringify({ interval, draftMessage: draftMessage ?? null })
	});
	if (!res.ok) throw new Error(await parseErr(res, 'Gagal menyetujui jadwal follow-up.'));
	const json = await res.json();
	return json.lead as ProactiveFollowupLead;
}

export async function dismissFollowupLead(
	leadId: string,
	reason?: string
): Promise<ProactiveFollowupLead> {
	const res = await fetch(`/api/owner/followup/leads/${encodeURIComponent(leadId)}/dismiss`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		credentials: 'include',
		body: JSON.stringify(reason ? { reason } : {})
	});
	if (!res.ok) throw new Error(await parseErr(res, 'Gagal mengabaikan prospek.'));
	const json = await res.json();
	return json.lead as ProactiveFollowupLead;
}

export async function convertFollowupLead(leadId: string): Promise<ProactiveFollowupLead> {
	const res = await fetch(`/api/owner/followup/leads/${encodeURIComponent(leadId)}/convert`, {
		method: 'POST',
		headers: { Accept: 'application/json' },
		credentials: 'include'
	});
	if (!res.ok) throw new Error(await parseErr(res, 'Gagal menandai prospek sebagai Deal.'));
	const json = await res.json();
	return json.lead as ProactiveFollowupLead;
}
