export type AdminAlertSeverity = 'low' | 'medium' | 'high' | 'critical';
export type AdminAlertStatus = 'open' | 'acknowledged' | 'resolved';
export type AdminSystemLogLevel = 'debug' | 'info' | 'warn' | 'error' | 'fatal';
export type ModerationCategory = 'sara' | 'profanity' | 'spam';

export interface AdminAlertItem {
	id: string;
	severity: AdminAlertSeverity;
	title: string;
	description: string;
	status: AdminAlertStatus;
	createdAt: string;
	updatedAt: string;
}

export interface AdminAlertsResponse {
	items: AdminAlertItem[];
	summary: {
		totalAlerts: number;
		openAlerts: number;
		acknowledgedAlerts: number;
		resolvedAlerts: number;
		openCritical: number;
		openHigh: number;
	};
}

export interface AdminSystemHealthRow {
	component: string;
	level: AdminSystemLogLevel;
	errorCount: number;
	lastOccurredAt: string | null;
}

export interface AdminLiveComponentHealth {
	id: string;
	label: string;
	componentFilter: string | null;
	status: 'healthy' | 'degraded' | 'offline' | 'disabled';
	latencyMs: number | null;
	detail: string;
	errors24h: number;
	warns24h: number;
	lastActivityAt: string | null;
}

export interface AdminSystemLogItem {
	id: string;
	level: AdminSystemLogLevel;
	component: string;
	code: string;
	message: string;
	metadata: Record<string, unknown>;
	createdAt: string;
}

export interface AdminSystemLogsResponse {
	health24h: AdminSystemHealthRow[];
	liveComponents?: AdminLiveComponentHealth[];
	components: string[];
	items: AdminSystemLogItem[];
	summary: {
		totalLogs: number;
		errors24h: number;
		warns24h: number;
		olderThan30d: number;
	};
}

export interface AdminChannelHealthRow {
	ownerId: string;
	businessName: string;
	email: string;
	ownerStatus: string;
	channelType: 'whatsapp' | 'telegram' | 'google';
	connectionId: string;
	status: string;
	updatedAt: string | null;
	detailHint: string | null;
}

export interface AdminChannelsHealthResponse {
	items: AdminChannelHealthRow[];
	summary: {
		totalConnections: number;
		healthyCount: number;
		errorCount: number;
		disconnectedCount: number;
	};
}

export interface ModerationLexiconItem {
	id: string;
	term: string;
	category: ModerationCategory;
	is_active: boolean;
	requires_ai_check: boolean;
	source: 'seed' | 'admin';
	notes: string | null;
	created_at: string;
	updated_at: string;
}

export interface ModerationLexiconsResponse {
	lexicons: ModerationLexiconItem[];
	total: number;
}
