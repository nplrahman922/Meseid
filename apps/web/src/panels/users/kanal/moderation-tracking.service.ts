/**
 * Service untuk memantau daftar strike pelanggar, log pelanggaran moderasi,
 * reset strike, dan pemblokiran manual oleh Owner.
 */
import type {
	ModerationLogItem,
	ModerationStrikeItem,
	ModerationStrikeSummary
} from './kanal.types';

export interface StrikeFilterParams {
	channel?: 'all' | 'whatsapp' | 'telegram';
	minWarnings?: number;
}

export interface LogFilterParams {
	channel?: 'all' | 'whatsapp' | 'telegram';
	senderId?: string | null;
	chatId?: string | null;
	category?: string | null;
	limit?: number;
}

export async function fetchModerationStrikes(filter?: StrikeFilterParams): Promise<{
	success: boolean;
	strikes?: ModerationStrikeItem[];
	summary?: ModerationStrikeSummary;
	error?: string;
}> {
	try {
		const params = new URLSearchParams();
		if (filter?.channel && filter.channel !== 'all') params.set('channel', filter.channel);
		if (filter?.minWarnings && filter.minWarnings > 1) {
			params.set('min_warnings', String(filter.minWarnings));
		}
		const qs = params.toString();
		const res = await fetch(`/api/owner/kanal/moderation/strikes${qs ? `?${qs}` : ''}`, {
			headers: { Accept: 'application/json' },
			credentials: 'include'
		});
		const json = await res.json();
		if (!res.ok || json.status !== 'ok') {
			return { success: false, error: json.message || 'Gagal memuat daftar strike.' };
		}
		return {
			success: true,
			strikes: Array.isArray(json.data?.strikes) ? json.data.strikes : [],
			summary: json.data?.summary || { total_offenders: 0, flagged_three_plus: 0 }
		};
	} catch (err: any) {
		return { success: false, error: err.message || 'Network error' };
	}
}

export async function fetchModerationLogs(filter?: LogFilterParams): Promise<{
	success: boolean;
	logs?: ModerationLogItem[];
	error?: string;
}> {
	try {
		const params = new URLSearchParams();
		if (filter?.channel && filter.channel !== 'all') params.set('channel', filter.channel);
		if (filter?.senderId) params.set('sender_id', filter.senderId);
		if (filter?.chatId) params.set('chat_id', filter.chatId);
		if (filter?.category && filter.category !== 'all') params.set('category', filter.category);
		params.set('limit', String(filter?.limit ?? 50));
		const res = await fetch(`/api/owner/kanal/moderation/logs?${params.toString()}`, {
			headers: { Accept: 'application/json' },
			credentials: 'include'
		});
		const json = await res.json();
		if (!res.ok || json.status !== 'ok') {
			return { success: false, error: json.message || 'Gagal memuat log pelanggaran.' };
		}
		const resolvedLogs = Array.isArray(json.data?.logs)
			? json.data.logs
			: Array.isArray(json.logs)
				? json.logs
				: [];
		return {
			success: true,
			logs: resolvedLogs
		};
	} catch (err: any) {
		return { success: false, error: err.message || 'Network error' };
	}
}

export async function resetModerationStrike(
	strikeId: string
): Promise<{ success: boolean; error?: string }> {
	try {
		const res = await fetch(`/api/owner/kanal/moderation/strikes/${encodeURIComponent(strikeId)}`, {
			method: 'DELETE',
			headers: { Accept: 'application/json' },
			credentials: 'include'
		});
		const json = await res.json();
		if (!res.ok || json.status !== 'ok') {
			return { success: false, error: json.message || 'Gagal mereset hitungan peringatan.' };
		}
		return { success: true };
	} catch (err: any) {
		return { success: false, error: err.message || 'Network error' };
	}
}

export async function blockModerationSender(input: {
	channel: 'whatsapp' | 'telegram';
	senderId: string;
	senderName?: string | null;
}): Promise<{ success: boolean; error?: string }> {
	try {
		const res = await fetch('/api/owner/kanal/access-rules', {
			method: 'PUT',
			headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
			credentials: 'include',
			body: JSON.stringify({
				channel: input.channel,
				target_type: 'number',
				target_id: input.senderId,
				target_name: input.senderName || input.senderId,
				status: 'blocked'
			})
		});
		const json = await res.json();
		if (!res.ok || json.status !== 'ok') {
			return { success: false, error: json.message || 'Gagal memblokir kontak.' };
		}
		return { success: true };
	} catch (err: any) {
		return { success: false, error: err.message || 'Network error' };
	}
}

export async function fetchBlockedTargetKeys(): Promise<Set<string>> {
	try {
		const res = await fetch('/api/owner/kanal/access-rules', {
			headers: { Accept: 'application/json' },
			credentials: 'include'
		});
		if (!res.ok) return new Set();
		const json = await res.json();
		const rules = Array.isArray(json.data?.rules) ? json.data.rules : [];
		const blocked = new Set<string>();
		for (const r of rules) {
			if (r.status === 'blocked' && r.target_id) {
				blocked.add(`${r.channel}:${r.target_id}`);
			}
		}
		return blocked;
	} catch {
		return new Set();
	}
}
