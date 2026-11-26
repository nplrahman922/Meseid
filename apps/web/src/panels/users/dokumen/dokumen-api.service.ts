import { sanitizeUserErrorMessage } from '../../../lib/errorMessage';
import type {
	BackendDocumentRecord,
	DocumentKind,
	GeneralDocTemplateKey,
	WorkspaceStatusPayload,
} from './dokumen.types';

async function parseJson<T>(res: Response, fallbackMsg: string): Promise<T> {
	const json = await res.json().catch(() => null);
	const isOkPayload = Boolean(
		res.ok && json && !json.error && (json.status === 'ok' || json.success === true || 'data' in json)
	);
	if (!isOkPayload) {
		const rawErr = json?.error?.message || json?.message || '';
		throw new Error(sanitizeUserErrorMessage(rawErr, fallbackMsg, res.status));
	}
	return (json.data !== undefined ? json.data : json) as T;
}

export async function fetchWorkspaceStatus(fiscalYear?: number): Promise<WorkspaceStatusPayload> {
	const qs = fiscalYear ? `?fiscalYear=${fiscalYear}` : '';
	const res = await fetch(`/api/owner/dokumen/workspace/status${qs}`, {
		credentials: 'include',
		headers: { Accept: 'application/json' },
	});
	return parseJson<WorkspaceStatusPayload>(res, 'Gagal memuat status Google Drive Workspace');
}

export async function initWorkspace(fiscalYear?: number): Promise<WorkspaceStatusPayload['binding']> {
	const res = await fetch('/api/owner/dokumen/workspace/init', {
		method: 'POST',
		credentials: 'include',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		body: JSON.stringify(fiscalYear ? { fiscalYear } : {}),
	});
	return parseJson(res, 'Gagal menginisialisasi folder Meseid di Google Drive');
}

export async function bindWorkspace(payload: {
	fiscalYear?: number;
	driveRootFolderId?: string | null;
	sheet01Id?: string | null;
	sheet02Id?: string | null;
	sheet03Id?: string | null;
	sheet04Id?: string | null;
	exportFolderId?: string | null;
}): Promise<WorkspaceStatusPayload['binding']> {
	const res = await fetch('/api/owner/dokumen/workspace/bind', {
		method: 'PUT',
		credentials: 'include',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		body: JSON.stringify(payload),
	});
	return parseJson(res, 'Gagal mengikat ID Google Drive / Spreadsheet');
}

export async function resyncWorkspace(payload: {
	scope?: 'verify' | 'tab' | 'full';
	tabTitle?: string;
	fiscalYear?: number;
} = {}): Promise<{
	bindingStatus?: string;
	checkedSheets?: number;
	issues?: string[];
	mode?: string;
	backupTabTitle?: string;
	syncedRows?: number;
}> {
	const res = await fetch('/api/owner/dokumen/workspace/resync', {
		method: 'POST',
		credentials: 'include',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		body: JSON.stringify({
			scope: payload.scope ?? 'verify',
			tabTitle: payload.tabTitle,
			fiscalYear: payload.fiscalYear,
		}),
	});
	return parseJson(res, 'Gagal melakukan resync Google Sheets');
}

export async function fetchDocuments(filter: {
	kind?: DocumentKind;
	syncStatus?: 'current' | 'outdated';
	from?: string;
	to?: string;
	q?: string;
	limit?: number;
} = {}): Promise<BackendDocumentRecord[]> {
	const params = new URLSearchParams();
	if (filter.kind) params.set('kind', filter.kind);
	if (filter.syncStatus) params.set('syncStatus', filter.syncStatus);
	if (filter.from) params.set('from', filter.from);
	if (filter.to) params.set('to', filter.to);
	if (filter.q) params.set('q', filter.q);
	if (filter.limit) params.set('limit', String(filter.limit));

	const url = `/api/owner/dokumen${params.toString() ? `?${params.toString()}` : ''}`;
	const res = await fetch(url, {
		credentials: 'include',
		headers: { Accept: 'application/json' },
	});
	return parseJson<BackendDocumentRecord[]>(res, 'Gagal mengambil daftar dokumen');
}

export async function exportFinanceReport(payload: {
	periodStart: string;
	periodEnd: string;
	format: 'pdf' | 'xlsx';
	granularity?: 'auto' | 'daily' | 'weekly' | 'monthly' | 'annual';
	reportScope?: string;
}): Promise<{
	documentId: string;
	versionNo: number;
	fileName: string;
	format: string;
	granularity: string;
	driveWebViewLink?: string | null;
}> {
	const res = await fetch('/api/owner/dokumen/export-finance', {
		method: 'POST',
		credentials: 'include',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		body: JSON.stringify(payload),
	});
	return parseJson(res, 'Gagal mengekspor laporan keuangan');
}

export function getDocumentDownloadUrl(documentId: string, versionNo?: number): string {
	return versionNo
		? `/api/owner/dokumen/${encodeURIComponent(documentId)}/download?version=${versionNo}`
		: `/api/owner/dokumen/${encodeURIComponent(documentId)}/download`;
}

export async function createTemplateDocument(payload: {
	templateKey: GeneralDocTemplateKey;
	title?: string;
	outputFormat?: 'pdf' | 'docx';
	fields: Record<string, any>;
}): Promise<{
	documentId: string;
	versionNo: number;
	title: string;
	fileName: string;
}> {
	const res = await fetch('/api/owner/dokumen/templates', {
		method: 'POST',
		credentials: 'include',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		body: JSON.stringify(payload),
	});
	return parseJson(res, 'Gagal membuat dokumen template');
}

export async function patchDocumentFields(
	documentId: string,
	payload: {
		fields: Record<string, any>;
		title?: string;
		outputFormat?: 'pdf' | 'docx';
		changeNote?: string;
	}
): Promise<{ documentId: string; versionNo: number; title: string; fileName: string }> {
	const res = await fetch(`/api/owner/dokumen/${encodeURIComponent(documentId)}/fields`, {
		method: 'PATCH',
		credentials: 'include',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		body: JSON.stringify(payload),
	});
	return parseJson(res, 'Gagal memperbarui isi dokumen');
}

export async function revertDocumentVersion(
	documentId: string,
	payload: { targetVersionNo: number; outputFormat?: 'pdf' | 'docx' }
): Promise<{ documentId: string; versionNo: number; revertedFromVersion: number }> {
	const res = await fetch(`/api/owner/dokumen/${encodeURIComponent(documentId)}/revert`, {
		method: 'POST',
		credentials: 'include',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		body: JSON.stringify(payload),
	});
	return parseJson(res, 'Gagal mengembalikan versi dokumen');
}
