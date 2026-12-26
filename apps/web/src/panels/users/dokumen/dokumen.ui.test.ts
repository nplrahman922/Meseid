import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	createTemplateDocument,
	exportFinanceReport,
	fetchDocuments,
	fetchWorkspaceStatus,
	getDocumentDownloadUrl,
	patchDocumentFields,
	revertDocumentVersion
} from './dokumen-api.service';

describe('Dokumen Umum, Kwitansi & Workspace API Service', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('fetches workspace status and filtered document list via /api/owner/dokumen', async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce({
				ok: true,
				json: async () => ({ status: 'ok', data: { connected: true, binding: { fiscalYear: 2026 } } })
			})
			.mockResolvedValueOnce({
				ok: true,
				json: async () => ({
					status: 'ok',
					data: [{ id: 'doc-1', title: 'Kwitansi #01', kind: 'receipt' }]
				})
			});
		vi.stubGlobal('fetch', fetchMock);

		const ws = await fetchWorkspaceStatus(2026);
		expect((ws as any).connected).toBe(true);
		expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/owner/dokumen/workspace/status?fiscalYear=2026');

		const docs = await fetchDocuments({ kind: 'receipt' as any, q: 'Kwitansi', limit: 20 });
		expect(docs).toHaveLength(1);
		expect(fetchMock.mock.calls[1]?.[0]).toContain('/api/owner/dokumen?');
		expect(fetchMock.mock.calls[1]?.[0]).toContain('q=Kwitansi');
	});

	it('creates template document, patches fields, reverts version & builds download URL', async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce({
				ok: true,
				json: async () => ({ status: 'ok', data: { documentId: 'd1', versionNo: 1, title: 'Kwitansi', fileName: 'k.pdf' } })
			})
			.mockResolvedValueOnce({
				ok: true,
				json: async () => ({ status: 'ok', data: { documentId: 'd1', versionNo: 2, title: 'Kwitansi Rev', fileName: 'k-v2.pdf' } })
			})
			.mockResolvedValueOnce({
				ok: true,
				json: async () => ({ status: 'ok', data: { documentId: 'd1', versionNo: 3, revertedFromVersion: 1 } })
			});
		vi.stubGlobal('fetch', fetchMock);

		const created = await createTemplateDocument({
			templateKey: 'receipt' as any,
			fields: { recipientName: 'Budi', amount: 1500000 }
		});
		expect(created.versionNo).toBe(1);

		const patched = await patchDocumentFields('d1', { fields: { amount: 2000000 }, changeNote: 'Revisi nominal' });
		expect(patched.versionNo).toBe(2);
		expect((fetchMock.mock.calls[1]?.[1] as any)?.method).toBe('PATCH');

		const reverted = await revertDocumentVersion('d1', { targetVersionNo: 1 });
		expect(reverted.revertedFromVersion).toBe(1);

		expect(getDocumentDownloadUrl('d1')).toBe('/api/owner/dokumen/d1/download');
		expect(getDocumentDownloadUrl('d1', 2)).toBe('/api/owner/dokumen/d1/download?version=2');
	});

	it('throws sanitized error when Pro-only finance export is rejected with 403', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn().mockResolvedValueOnce({
				ok: false,
				status: 403,
				json: async () => ({ error: { message: 'Fitur ini khusus paket Pro.' } })
			})
		);

		await expect(
			exportFinanceReport({ periodStart: '2026-11-01', periodEnd: '2026-11-30', format: 'pdf' })
		).rejects.toThrow('Fitur ini khusus paket Pro.');
	});
});
