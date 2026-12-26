import type {
	InspectKbSheetResponse,
	KbSheetPickerConfig,
	KbSheetQuota,
	KbSheetSource,
	KbSheetSourceMode
} from './knowledge-base.types';

export async function fetchLiveSheets(): Promise<{ items: KbSheetSource[]; quota: KbSheetQuota }> {
	const res = await fetch('/api/owner/kb/sheets', {
		method: 'GET',
		headers: { Accept: 'application/json' },
		credentials: 'include'
	});
	const json: any = await res.json();
	if (!res.ok || json.status === 'error') {
		throw new Error(json.message || 'Gagal memuat daftar Live Spreadsheet.');
	}
	const payload = json.data ?? json;
	return {
		items: payload.items || [],
		quota: payload.quota || { used: 0, limit: 2, tier: 'free' }
	};
}

export async function fetchKbSheetPickerConfig(): Promise<KbSheetPickerConfig> {
	const res = await fetch('/api/owner/kb/sheets/picker-config', {
		method: 'GET',
		headers: { Accept: 'application/json' },
		credentials: 'include'
	});
	const json: any = await res.json();
	if (!res.ok || json.status === 'error') {
		return { pickerEnabled: false, hasDriveScope: false, apiKey: null, appId: null, accessToken: null };
	}
	const payload = json.data ?? json;
	return {
		pickerEnabled: Boolean(payload.pickerEnabled),
		hasDriveScope: Boolean(payload.hasDriveScope),
		apiKey: payload.apiKey ?? null,
		appId: payload.appId ?? null,
		accessToken: payload.accessToken ?? null
	};
}

export async function inspectKbSheet(payload: {
	sourceMode: KbSheetSourceMode;
	spreadsheetUrlOrId: string;
	sheetName?: string;
	sheetGid?: string;
	headerRowIndex?: number;
}): Promise<InspectKbSheetResponse> {
	const res = await fetch('/api/owner/kb/sheets/inspect', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		credentials: 'include',
		body: JSON.stringify(payload)
	});
	const json: any = await res.json();
	const data = json.data ?? json;
	if (!res.ok || json.status === 'error' || !data?.spreadsheetId) {
		throw new Error(json.message || 'Gagal memeriksa isi Google Sheets.');
	}
	return data as InspectKbSheetResponse;
}

export async function createDriveKbSheet(payload: {
	title: string;
	sheetName?: string;
	headers?: string[];
	initialRows?: string[][];
}): Promise<{ spreadsheetId: string; title: string; webViewLink: string; sheetName: string }> {
	const res = await fetch('/api/owner/kb/sheets/create-in-drive', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		credentials: 'include',
		body: JSON.stringify(payload)
	});
	const json: any = await res.json();
	const data = json.data ?? json;
	if (!res.ok || json.status === 'error' || !data?.spreadsheetId) {
		throw new Error(json.message || 'Gagal membuat Google Spreadsheet baru di Drive.');
	}
	return data;
}

export async function createLiveSheetSource(payload: {
	title: string;
	category?: string;
	sourceMode: KbSheetSourceMode;
	spreadsheetUrlOrId: string;
	sheetName?: string;
	sheetGid?: string;
	headerRowIndex?: number;
	selectedColumns: string[];
	isInternal?: boolean;
	isActive?: boolean;
	aiInstructions?: string | null;
	syncTtlSeconds?: number;
}): Promise<KbSheetSource> {
	const res = await fetch('/api/owner/kb/sheets', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		credentials: 'include',
		body: JSON.stringify(payload)
	});
	const json: any = await res.json();
	const item = json.data?.item ?? json.item;
	if (!res.ok || json.status === 'error' || !item) {
		throw new Error(json.message || 'Gagal menautkan sumber Live Spreadsheet.');
	}
	return item;
}

export async function updateLiveSheetSource(
	id: string,
	payload: {
		title?: string;
		category?: string;
		sheetName?: string;
		sheetGid?: string | null;
		headerRowIndex?: number;
		selectedColumns?: string[];
		isInternal?: boolean;
		isActive?: boolean;
		aiInstructions?: string | null;
		syncTtlSeconds?: number;
	}
): Promise<KbSheetSource> {
	const res = await fetch(`/api/owner/kb/sheets/${id}`, {
		method: 'PUT',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		credentials: 'include',
		body: JSON.stringify(payload)
	});
	const json: any = await res.json();
	const item = json.data?.item ?? json.item;
	if (!res.ok || json.status === 'error' || !item) {
		throw new Error(json.message || 'Gagal memperbarui pengaturan Live Spreadsheet.');
	}
	return item;
}

export async function syncLiveSheetSource(
	id: string
): Promise<{ item: KbSheetSource; synced: boolean; errorMessage?: string }> {
	const res = await fetch(`/api/owner/kb/sheets/${id}/sync`, {
		method: 'POST',
		headers: { Accept: 'application/json' },
		credentials: 'include'
	});
	const json: any = await res.json();
	const data = json.data ?? json;
	if (!res.ok || json.status === 'error' || !data?.item) {
		throw new Error(json.message || 'Gagal menyinkronkan Live Spreadsheet.');
	}
	return {
		item: data.item,
		synced: Boolean(data.synced),
		errorMessage: data.errorMessage
	};
}

export async function deleteLiveSheetSource(id: string): Promise<boolean> {
	const res = await fetch(`/api/owner/kb/sheets/${id}`, {
		method: 'DELETE',
		headers: { Accept: 'application/json' },
		credentials: 'include'
	});
	const json: any = await res.json();
	if (!res.ok || json.status === 'error') {
		throw new Error(json.message || 'Gagal menghapus tautan Live Spreadsheet.');
	}
	return true;
}

/**
 * Parser CSV ringan untuk fitur opsional unggah template CSV saat membuat Google Sheet baru di Drive.
 */
export function parseLocalCsvText(rawText: string): { headers: string[]; rows: string[][] } {
	const input = rawText.replace(/^\uFEFF/, '');
	const matrix: string[][] = [];
	let row: string[] = [];
	let cell = '';
	let inQuotes = false;

	for (let i = 0; i < input.length; i++) {
		const ch = input[i];
		if (inQuotes) {
			if (ch === '"') {
				if (input[i + 1] === '"') {
					cell += '"';
					i++;
				} else {
					inQuotes = false;
				}
			} else {
				cell += ch;
			}
			continue;
		}
		if (ch === '"') inQuotes = true;
		else if (ch === ',') {
			row.push(cell);
			cell = '';
		} else if (ch === '\r' || ch === '\n') {
			if (ch === '\r' && input[i + 1] === '\n') i++;
			row.push(cell);
			matrix.push(row);
			row = [];
			cell = '';
		} else {
			cell += ch;
		}
	}
	if (cell.length > 0 || row.length > 0) {
		row.push(cell);
		matrix.push(row);
	}

	const nonEmpty = matrix.filter((r) => r.some((c) => c.trim().length > 0));
	if (nonEmpty.length === 0) return { headers: [], rows: [] };
	return {
		headers: nonEmpty[0].map((h) => h.trim()),
		rows: nonEmpty.slice(1)
	};
}

export function buildInspectSnapshotFromSheet(sheet: KbSheetSource): InspectKbSheetResponse {
	return {
		spreadsheetId: sheet.spreadsheet_id,
		spreadsheetTitle: sheet.title,
		spreadsheetUrl: sheet.spreadsheet_url || '',
		sheets: [{ title: sheet.sheet_name, gid: sheet.sheet_gid }],
		activeSheetName: sheet.sheet_name,
		activeSheetGid: sheet.sheet_gid,
		headerRowIndex: sheet.header_row_index || 1,
		headers: sheet.available_columns.length > 0 ? sheet.available_columns : sheet.selected_columns,
		previewRows: sheet.preview_rows || [],
		totalValidRows: sheet.row_count || 0
	};
}
