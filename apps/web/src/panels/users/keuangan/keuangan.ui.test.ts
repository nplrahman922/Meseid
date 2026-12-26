import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatJournalBusinessDisplay } from './helpers/journal-display.helper';
import { createJournal, deleteJournal, fetchAccounts, fetchJournals } from './keuangan-api.service';
import type { JournalRecord } from './keuangan.types';

describe('Keuangan SAK EMKM API Service & Journal Display Helper', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('translates reversal journal descriptions into readable Indonesian business labels', () => {
		const original: JournalRecord = {
			id: '11111111-2222-4333-8444-555555555555',
			journal_number: 'JU-2026-001',
			tx_date: '2026-11-20',
			description: 'Pelunasan utang supplier kain',
			kind: 'normal',
			is_reversed: true,
			lines: []
		} as any;

		const reversalDebt: JournalRecord = {
			id: '22222222-3333-4444-8555-666666666666',
			journal_number: 'JU-2026-002',
			tx_date: '2026-11-21',
			description: 'Reversal of journal 11111111-2222-4333-8444-555555555555: salah nominal',
			kind: 'reversal',
			lines: [{ account_code: '2-101', account_name: 'Utang Usaha', debit: 0, credit: 500000 }]
		} as any;

		const display = formatJournalBusinessDisplay(reversalDebt, [original, reversalDebt]);
		expect(display.badgeLabel).toBe('Batal Pelunasan Utang');
		expect(display.badgeTone).toBe('indigo');
		expect(display.title).toContain('Pelunasan utang supplier kain');
		expect(display.subNote).toBe('Penyesuaian atas JU-2026-001');

		const normalDisplay = formatJournalBusinessDisplay(original, [original]);
		expect(normalDisplay.badgeLabel).toBe('Dibatalkan');
		expect(normalDisplay.badgeTone).toBe('rose');
	});

	it('fetches COA accounts, lists journals, creates & deletes journals via /api/owner/keuangan', async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce({
				ok: true,
				json: async () => ({ status: 'ok', data: [{ code: '1-101', name: 'Kas' }] })
			})
			.mockResolvedValueOnce({
				ok: true,
				json: async () => ({ status: 'ok', data: { items: [{ id: 'j1', description: 'Penjualan' }] } })
			})
			.mockResolvedValueOnce({
				ok: true,
				json: async () => ({ status: 'ok', data: { id: 'j2' } })
			})
			.mockResolvedValueOnce({
				ok: true,
				json: async () => ({ status: 'ok', data: { reversed: true } })
			});
		vi.stubGlobal('fetch', fetchMock);

		const accounts = await fetchAccounts();
		expect(accounts).toHaveLength(1);
		expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/owner/keuangan/accounts?activeOnly=true');

		const journals = await fetchJournals({ from: '2026-11-01', to: '2026-11-30', q: 'Penjualan' });
		expect(journals.items).toHaveLength(1);

		const created = await createJournal({
			txDate: '2026-11-27',
			description: 'Penjualan Tunai',
			lines: [
				{ accountCode: '1-101', debit: 100000, credit: 0 },
				{ accountCode: '4-101', debit: 0, credit: 100000 }
			]
		});
		expect(created.id).toBe('j2');
		expect((fetchMock.mock.calls[2]?.[1] as any)?.method).toBe('POST');

		const deleted = await deleteJournal('j2', 'Salah input');
		expect(deleted.reversed).toBe(true);
		expect((fetchMock.mock.calls[3]?.[1] as any)?.method).toBe('DELETE');
	});
});
