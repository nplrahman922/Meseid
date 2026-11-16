import type { ModerationLogItem, ModerationStrikeItem } from './kanal.types';

export function filterStrikesByQuery(
	strikes: ModerationStrikeItem[],
	query: string
): ModerationStrikeItem[] {
	const q = query.trim().toLowerCase();
	if (!q) return strikes;
	return strikes.filter((item) => {
		return (
			(item.sender_name || '').toLowerCase().includes(q) ||
			item.sender_id.toLowerCase().includes(q) ||
			(item.chat_title || '').toLowerCase().includes(q) ||
			item.chat_id.toLowerCase().includes(q) ||
			(item.last_matched_word || '').toLowerCase().includes(q)
		);
	});
}

export function filterLogsByQuery(
	logs: ModerationLogItem[],
	query: string
): ModerationLogItem[] {
	const q = query.trim().toLowerCase();
	if (!q) return logs;
	return logs.filter((item) => {
		return (
			(item.sender_name || '').toLowerCase().includes(q) ||
			item.sender_id.toLowerCase().includes(q) ||
			(item.chat_title || '').toLowerCase().includes(q) ||
			(item.message_text || '').toLowerCase().includes(q) ||
			(item.ai_reason || '').toLowerCase().includes(q)
		);
	});
}

export function getDecisionSourceLabel(source: string): string {
	switch (source) {
		case 'ai_verified':
			return 'AI Verifier';
		case 'hard_block':
			return 'Strict / Langsung';
		default:
			return source || 'Sistem';
	}
}

export function formatModerationDate(iso: string): string {
	if (!iso) return '-';
	const date = new Date(iso);
	if (Number.isNaN(date.getTime())) return iso;
	return date.toLocaleString('id-ID', {
		day: '2-digit',
		month: 'short',
		hour: '2-digit',
		minute: '2-digit'
	});
}
