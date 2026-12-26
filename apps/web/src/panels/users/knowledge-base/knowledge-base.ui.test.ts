import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	batchImportKnowledgeBase,
	createKnowledgeBaseEntry,
	deleteKnowledgeBaseEntry,
	fetchKnowledgeBaseList,
	fetchUnansweredQuestions,
	getKnowledgeBaseMediaUrl,
	resolveUnansweredQuestion,
	updateKnowledgeBaseEntry
} from './knowledge-base-api.service';
import {
	createDriveKbSheet,
	createLiveSheetSource,
	deleteLiveSheetSource,
	fetchKbSheetPickerConfig,
	fetchLiveSheets,
	inspectKbSheet,
	parseLocalCsvText,
	syncLiveSheetSource,
	updateLiveSheetSource
} from './knowledge-base-sheets-api.service';

describe('Knowledge Base, Media & Unanswered Questions API Service', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('performs CRUD operations and visibility filtering on /api/owner/kb', async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce({ ok: true, json: async () => ({ data: { items: [{ id: 'kb1', title: 'Harga', is_internal: false }] } }) })
			.mockResolvedValueOnce({ ok: true, json: async () => ({ status: 'ok', data: { item: { id: 'kb2', title: 'SOP Internal', is_internal: true } } }) })
			.mockResolvedValueOnce({ ok: true, json: async () => ({ status: 'ok', data: { item: { id: 'kb2', title: 'SOP Internal Rev', is_internal: true } } }) })
			.mockResolvedValueOnce({ ok: true, json: async () => ({ status: 'ok' }) });
		vi.stubGlobal('fetch', fetchMock);

		const list = await fetchKnowledgeBaseList({ category: 'produk', is_internal: false });
		expect(list).toHaveLength(1);
		expect(fetchMock.mock.calls[0]?.[0]).toContain('is_internal=false');

		const created = await createKnowledgeBaseEntry({
			category: ' operasional ',
			title: ' SOP Internal ',
			content: ' Modal HPP ',
			is_internal: true
		});
		expect(created.id).toBe('kb2');

		const updated = await updateKnowledgeBaseEntry('kb2', { title: 'SOP Internal Rev' });
		expect(updated.title).toBe('SOP Internal Rev');

		const deleted = await deleteKnowledgeBaseEntry('kb2');
		expect(deleted).toBe(true);
	});

	it('handles batch import, unanswered questions resolution & media URL helper', async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce({ ok: true, json: async () => ({ status: 'ok', data: { items: [{ id: 'b1' }, { id: 'b2' }] } }) })
			.mockResolvedValueOnce({ ok: true, json: async () => ({ data: { questions: [{ id: 'q1', question_text: 'Buka cabang?' }] } }) })
			.mockResolvedValueOnce({ ok: true, json: async () => ({ status: 'ok', data: { question: { id: 'q1', is_resolved: true } } }) });
		vi.stubGlobal('fetch', fetchMock);

		const imported = await batchImportKnowledgeBase([
			{ category: 'produk', title: 'Item 1', content: 'Rp 10rb' },
			{ category: 'produk', title: 'Item 2', content: 'Rp 20rb' }
		] as any);
		expect(imported).toHaveLength(2);

		const unanswered = await fetchUnansweredQuestions(false);
		expect(unanswered).toHaveLength(1);

		const resolved = await resolveUnansweredQuestion('q1', 'b1');
		expect((resolved as any).is_resolved).toBe(true);

		expect(getKnowledgeBaseMediaUrl('kb1', 'med9')).toBe('/api/owner/kb/kb1/media/med9');
	});

	it('manages Live Spreadsheet KB sources, inspect, sync & CSV parser', async () => {
		const sampleSheet = {
			id: 'sh1',
			title: 'Database Mentor',
			category: 'Data Langsung',
			source_mode: 'public_url',
			spreadsheet_id: '1dxkXeVW2rxENO-XL2Bp4ZtgokCDjOu8QRi2kEPKqtEs',
			spreadsheet_url: 'https://docs.google.com/spreadsheets/d/1dxkXeVW2rxENO-XL2Bp4ZtgokCDjOu8QRi2kEPKqtEs/edit',
			sheet_name: 'Sheet1',
			sheet_gid: null,
			header_row_index: 1,
			available_columns: ['Domisili_Kota', 'No_WA_Mentor', 'Status'],
			selected_columns: ['Domisili_Kota', 'Status'],
			is_internal: false,
			is_active: true,
			ai_instructions: null,
			sync_ttl_seconds: 180,
			row_count: 3,
			preview_rows: [],
			sync_status: 'synced',
			last_synced_at: '2026-12-22T14:00:00.000Z',
			last_sync_error: null,
			created_at: '2026-12-22T14:00:00.000Z',
			updated_at: '2026-12-22T14:00:00.000Z'
		};

		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce({ ok: true, json: async () => ({ status: 'ok', message: 'ok', items: [sampleSheet], quota: { used: 1, limit: 2, tier: 'free' } }) })
			.mockResolvedValueOnce({ ok: true, json: async () => ({ status: 'ok', message: 'ok', pickerEnabled: false, hasDriveScope: true, apiKey: null, appId: null, accessToken: null }) })
			.mockResolvedValueOnce({ ok: true, json: async () => ({ status: 'ok', message: 'Pratinjau Google Sheets berhasil dimuat.', spreadsheetId: '1dxkXeVW2rxENO-XL2Bp4ZtgokCDjOu8QRi2kEPKqtEs', spreadsheetTitle: 'Mentor', spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/1dxkXeVW2rxENO-XL2Bp4ZtgokCDjOu8QRi2kEPKqtEs/edit', sheets: [{ title: 'Sheet1', gid: null }], activeSheetName: 'Sheet1', activeSheetGid: null, headerRowIndex: 1, headers: ['Domisili_Kota', 'Status'], previewRows: [], totalValidRows: 3 }) })
			.mockResolvedValueOnce({ ok: true, json: async () => ({ status: 'ok', message: 'ok', spreadsheetId: 'new-sheet-id', title: 'Stok', webViewLink: 'https://docs.google.com/spreadsheets/d/new-sheet-id/edit', sheetName: 'Data Utama' }) })
			.mockResolvedValueOnce({ ok: true, json: async () => ({ status: 'ok', message: 'ok', item: sampleSheet }) })
			.mockResolvedValueOnce({ ok: true, json: async () => ({ status: 'ok', message: 'ok', item: { ...sampleSheet, is_active: false } }) })
			.mockResolvedValueOnce({ ok: true, json: async () => ({ status: 'ok', message: 'ok', item: sampleSheet, synced: true }) })
			.mockResolvedValueOnce({ ok: true, json: async () => ({ status: 'ok' }) });
		vi.stubGlobal('fetch', fetchMock);

		const listed = await fetchLiveSheets();
		expect(listed.items).toHaveLength(1);
		expect(listed.quota.limit).toBe(2);

		const pickerCfg = await fetchKbSheetPickerConfig();
		expect(pickerCfg.hasDriveScope).toBe(true);

		const inspected = await inspectKbSheet({
			sourceMode: 'public_url',
			spreadsheetUrlOrId: '1dxkXeVW2rxENO-XL2Bp4ZtgokCDjOu8QRi2kEPKqtEs',
			headerRowIndex: 1
		});
		expect(inspected.headers).toEqual(['Domisili_Kota', 'Status']);

		const createdDrive = await createDriveKbSheet({ title: 'Stok' });
		expect(createdDrive.spreadsheetId).toBe('new-sheet-id');

		const created = await createLiveSheetSource({
			title: 'Database Mentor',
			sourceMode: 'public_url',
			spreadsheetUrlOrId: '1dxkXeVW2rxENO-XL2Bp4ZtgokCDjOu8QRi2kEPKqtEs',
			selectedColumns: ['Domisili_Kota', 'Status']
		});
		expect(created.id).toBe('sh1');

		const toggled = await updateLiveSheetSource('sh1', { isActive: false });
		expect(toggled.is_active).toBe(false);

		const synced = await syncLiveSheetSource('sh1');
		expect(synced.synced).toBe(true);

		expect(await deleteLiveSheetSource('sh1')).toBe(true);

		const parsedCsv = parseLocalCsvText('Kota,Software\nSemarang,"AutoCAD, SketchUp"\n');
		expect(parsedCsv.headers).toEqual(['Kota', 'Software']);
		expect(parsedCsv.rows).toEqual([['Semarang', 'AutoCAD, SketchUp']]);
	});
});
