export type KnowledgeBaseTab = 'entries' | 'sheets' | 'unanswered';
export type KbSheetSourceMode = 'google_drive' | 'public_url';
export type KbSheetSyncStatus = 'pending' | 'synced' | 'error';

export interface KbSheetSource {
	id: string;
	category: string;
	title: string;
	source_mode: KbSheetSourceMode;
	spreadsheet_id: string;
	spreadsheet_url: string | null;
	sheet_name: string;
	sheet_gid: string | null;
	header_row_index: number;
	available_columns: string[];
	selected_columns: string[];
	is_internal: boolean;
	is_active: boolean;
	ai_instructions: string | null;
	sync_ttl_seconds: number;
	row_count: number;
	preview_rows: Record<string, string>[];
	sync_status: KbSheetSyncStatus;
	last_synced_at: string | null;
	last_sync_error: string | null;
	created_at: string;
	updated_at: string;
}

export interface KbSheetQuota {
	used: number;
	limit: number;
	tier: 'free' | 'pro';
}

export interface KbSheetPickerConfig {
	pickerEnabled: boolean;
	hasDriveScope: boolean;
	apiKey: string | null;
	appId: string | null;
	accessToken: string | null;
}

export interface InspectKbSheetResponse {
	spreadsheetId: string;
	spreadsheetTitle: string;
	spreadsheetUrl: string;
	sheets: Array<{ title: string; gid: string | null }>;
	activeSheetName: string;
	activeSheetGid: string | null;
	headerRowIndex: number;
	headers: string[];
	previewRows: Record<string, string>[];
	totalValidRows: number;
}

export interface KnowledgeBaseMedia {
	id: string;
	kb_id: string;
	file_name: string;
	mime_type: string;
	byte_size: number;
	alt_description?: string | null;
	sort_order?: number;
	created_at?: string;
}

export interface KnowledgeBaseEntry {
	id: string;
	title: string;
	category: string;
	content: string;
	is_internal?: boolean;
	send_as_separate_bubble?: boolean;
	visibility_scope?: 'root' | 'sub_persona_only';
	sub_persona_ids?: string[];
	media?: KnowledgeBaseMedia[];
	created_at?: string;
	updated_at?: string;
	updatedAt?: string;
}

export interface PendingMediaUpload {
	file: File;
	altDescription?: string;
}

export interface UnansweredQuestion {
	id: string;
	question_text?: string;
	questionText?: string;
	channel?: 'whatsapp' | 'telegram';
	timestamp?: string;
	times_asked?: number;
	timesAsked?: number;
	resolved?: boolean;
	resolved_by_kb_id?: string | null;
	rejection_reason?: string;
	rejectionReason?: string;
	created_at?: string;
	updated_at?: string;
}

export interface NewEntryPayload {
	title: string;
	category: string;
	content: string;
	is_internal?: boolean;
	send_as_separate_bubble?: boolean;
	visibility_scope?: 'root' | 'sub_persona_only';
	sub_persona_ids?: string[];
}

export interface CsvKnowledgeBaseItem {
	title: string;
	category: string;
	content: string;
	is_internal?: boolean;
	send_as_separate_bubble?: boolean;
}
