export type FollowupInterval = '3_days' | '1_week' | '1_month' | 'now';

export type FollowupLeadStatus =
	| 'pending_approval'
	| 'scheduled'
	| 'sending'
	| 'sent'
	| 'cancelled_replied'
	| 'dismissed'
	| 'converted'
	| 'failed';

export type FollowupNotifyChannel = 'auto' | 'whatsapp' | 'telegram' | 'dashboard_only';

export interface ProactiveFollowupConfig {
	enabled: boolean;
	inactivity_hours: number;
	min_potential_score: number;
	daily_send_limit: number;
	notify_channel: FollowupNotifyChannel;
	custom_notify_recipient: string | null;
	respect_operating_hours: boolean;
	use_kb_context: boolean;
	custom_lead_criteria: string | null;
}

export interface ProactiveFollowupLead {
	id: string;
	ownerId: string;
	shortCode: string;
	channel: 'whatsapp' | 'telegram';
	customerSenderId: string;
	customerName: string | null;
	customerPhoneMasked: string | null;
	lastCustomerMessageAt: string;
	potentialScore: number;
	potentialLevel: 'high' | 'medium' | 'low';
	aiSummary: string;
	aiReason: string | null;
	suggestedInterval: FollowupInterval;
	draftMessage: string;
	finalMessage: string | null;
	selectedInterval: FollowupInterval | null;
	followupRound: number;
	status: FollowupLeadStatus;
	scheduledSendAt: string | null;
	sentAt: string | null;
	ownerNotifiedAt: string | null;
	ownerNotifyChannel: string | null;
	ownerDecisionSource: string | null;
	errorMessage: string | null;
	createdAt: string;
	updatedAt: string;
}

export interface ProactiveFollowupStats {
	pendingApproval: number;
	scheduled: number;
	sentThisMonth: number;
	sentToday: number;
	dailySendLimit: number;
	convertedCount: number;
	conversionRatePct: number;
}

export const INTERVAL_LABELS: Record<FollowupInterval, string> = {
	'3_days': '3 Hari',
	'1_week': '1 Minggu',
	'1_month': '1 Bulan',
	now: 'Kirim Sekarang'
};

export function formatInactiveDurationId(iso: string): string {
	const diffMs = Math.max(0, Date.now() - new Date(iso).getTime());
	const hours = Math.floor(diffMs / 3_600_000);
	if (hours < 24) return `Diam ${Math.max(1, hours)} jam`;
	const days = Math.floor(hours / 24);
	return `Diam ${days} hari`;
}

export function formatScheduledDateId(iso?: string | null): string {
	if (!iso) return '-';
	const dt = new Date(iso);
	if (Number.isNaN(dt.getTime())) return '-';
	return dt.toLocaleString('id-ID', {
		day: 'numeric',
		month: 'short',
		hour: '2-digit',
		minute: '2-digit'
	});
}
