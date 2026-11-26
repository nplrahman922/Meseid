export type ReportType = 'laba_rugi' | 'neraca';
export type ExportFormat = 'pdf' | 'word' | 'excel' | 'xlsx' | 'docx';
export type DocumentKind = 'laporan' | 'struk' | 'lainnya' | 'invoice' | 'quotation' | 'receipt' | 'inbound';
export type GeneralDocTemplateKey = 'invoice' | 'quotation' | 'receipt';

export interface BackendDocumentVersion {
	id: string;
	document_id: string;
	version_no: number;
	drive_revision_id?: string | null;
	checksum?: string | null;
	file_name?: string | null;
	mime?: string | null;
	byte_size?: number | null;
	snapshot_json?: GeneralDocSnapshot | null;
	diff_summary?: Array<{ path: string; before: unknown; after: unknown }> | null;
	change_note?: string | null;
	created_at: string;
}

export interface GeneralDocLineItem {
	name: string;
	qty: number;
	unit?: string;
	unitPrice: number;
	total: number;
}

export interface GeneralDocSnapshot {
	templateKey: GeneralDocTemplateKey;
	docNumber: string;
	issueDate: string;
	dueDate?: string;
	currency: 'IDR';
	issuer: { businessName: string; address?: string; phone?: string; email?: string };
	recipient: { name: string; company?: string; phone?: string; address?: string; email?: string };
	items: GeneralDocLineItem[];
	discount: number;
	taxRatePercent: number;
	subtotal: number;
	taxAmount: number;
	totalAmount: number;
	paymentStatus: 'unpaid' | 'partial' | 'paid';
	paymentMethod?: string;
	notes?: string;
}

export interface BackendDocumentRecord {
	id: string;
	kind: DocumentKind;
	title: string;
	drive_file_id: string;
	mime: string;
	period_start?: string | null;
	period_end?: string | null;
	period_granularity?: string | null;
	report_scope?: string | null;
	template_key?: GeneralDocTemplateKey | null;
	snapshot_json?: GeneralDocSnapshot | null;
	sync_status: 'current' | 'outdated';
	latest_version_no: number;
	versions: BackendDocumentVersion[];
	created_at: string;
	updated_at: string;
}

export interface FinanceSheetBindingRecord {
	id: string;
	owner_id: string;
	fiscal_year: number;
	drive_root_folder_id: string | null;
	sheet_01_id: string | null;
	sheet_02_id: string | null;
	sheet_03_id: string | null;
	sheet_04_id: string | null;
	export_folder_id: string | null;
	binding_status: 'uninitialized' | 'connected' | 'schema_corrupted' | 'missing_or_trashed' | 'sync_error';
	last_error: string | null;
	last_synced_at: string | null;
}

export interface WorkspaceStatusPayload {
	fiscalYear: number;
	businessName: string;
	isPro?: boolean;
	googleConnected: boolean;
	hasDriveScope: boolean;
	hasCalendarScope: boolean;
	accountEmail: string | null;
	binding: FinanceSheetBindingRecord | null;
	localBackupReady: boolean;
}

export interface DocumentItem {
	id: string;
	fileName: string;
	contentPeriod: string;
	latestVersion: string;
	fileSize: string;
	format: ExportFormat;
	updatedAt: string;
	syncStatus?: 'current' | 'outdated';
	kind?: DocumentKind;
	raw?: BackendDocumentRecord;
}

export interface RecentDownloadItem {
	id: string;
	documentId?: string;
	versionNo?: number;
	fileName: string;
	fileSize: string;
	updatedAt: string;
	version: string;
	format: ExportFormat;
	downloadUrl?: string;
}
