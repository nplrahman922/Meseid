export type ConnectionStatus = 'connected' | 'disconnected' | 'connecting' | 'qr_ready' | 'conflict';

export interface WhatsAppChannelState {
	status: ConnectionStatus;
	businessName: string;
	phoneNumber: string | null;
	phoneNumberMasked: string;
	qrCaption: string;
	qrDataUrl?: string;
	conflictReason?: string | null;
	ownerPhone?: string | null;
	ownerPhoneVerified?: boolean;
}

export interface TelegramChannelState {
	status: ConnectionStatus;
	botId: string | null;
	botUsername: string;
	tokenMasked: string;
	webhookStatus: 'healthy' | 'error' | 'untested';
	webhookDetail: string;
}

export interface KanalStatusData {
	businessName: string;
	whatsapp: {
		status: ConnectionStatus;
		phoneNumber: string | null;
		qr: string | null;
		conflictReason?: string | null;
	};
	telegram: {
		status: ConnectionStatus;
		botId: string | null;
		botUsername: string | null;
		tokenMasked: string | null;
	};
	ownerPhone: string | null;
	ownerPhoneVerified: boolean;
}

export interface GoogleIntegrationState {
	status: ConnectionStatus;
	accountEmail: string;
	accountType: string;
	calendarId?: string;
	timezone?: string;
	lastSyncedAt: string;
	calendarEnabled: boolean;
	driveEnabled: boolean;
	driveBindingStatus?: 'uninitialized' | 'connected' | 'schema_corrupted' | 'missing_or_trashed' | 'sync_error';
	driveRootFolderId?: string | null;
	sheet01Id?: string | null;
	sheet02Id?: string | null;
	sheet03Id?: string | null;
	sheet04Id?: string | null;
	exportFolderId?: string | null;
	workspaceLastSyncedAt?: string | null;
	workspaceError?: string | null;
}

export interface WhitelistContactItem {
	id: string;
	name: string;
	type: 'Grup' | 'Nomor';
	target: string;
	isActive: boolean;
	isSelected: boolean;
}

export interface AccessRuleItem {
	id: string;
	channel: 'whatsapp' | 'telegram';
	target_type: 'number' | 'group';
	target_id: string;
	target_name: string;
	custom_label: string | null;
	status: 'active' | 'disabled' | 'blocked';
	persona_mode: 'assistant' | 'admin';
	sub_persona_id?: string | null;
	sub_persona_name?: string | null;
	trigger_mode: 'mention_or_reply' | 'always';
	welcome_enabled?: boolean;
	welcome_template?: string | null;
	welcome_mention_member?: boolean;
	welcome_delay_seconds?: number;
	welcome_ai_enhance?: boolean;
	behavior_summary: string | null;
	behavior_analyzed_at: string | null;
	last_interaction_at: string | null;
	isSelected?: boolean;
	is_owner?: boolean;
}

export interface ConnectionLogItem {
	id: string;
	timestamp: string;
	title: string;
	description: string;
}

export type ModerationMode = 'smart_ai' | 'strict';

export interface ModerationSettingsPayload {
	bannedWords: string[];
	groupModerationEnabled: boolean;
	groupModerationMode: ModerationMode;
	groupModerationInstructions: string;
}

export interface ModerationStrikeItem {
	id: string;
	owner_id: string;
	channel: 'whatsapp' | 'telegram';
	chat_id: string;
	chat_title: string | null;
	sender_id: string;
	sender_name: string | null;
	warning_count: number;
	last_category: string | null;
	last_matched_word: string | null;
	last_violation_at: string;
	created_at: string;
	updated_at: string;
}

export interface ModerationStrikeSummary {
	total_offenders: number;
	flagged_three_plus: number;
}

export interface ModerationLogItem {
	id: string;
	owner_id: string;
	channel: 'whatsapp' | 'telegram';
	chat_id: string;
	chat_title: string | null;
	sender_id: string;
	sender_name: string | null;
	category: string;
	matched_word: string | null;
	message_text: string | null;
	decision_source: 'hard_block' | 'ai_verified' | string;
	ai_reason: string | null;
	strike_number: number;
	created_at: string;
}
