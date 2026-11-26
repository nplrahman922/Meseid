import type { JournalRecord } from '../keuangan.types';

export interface JournalBusinessDisplay {
	title: string;
	badgeLabel: string | null;
	badgeTone: 'slate' | 'amber' | 'rose' | 'indigo' | null;
	subNote: string | null;
}

const REVERSAL_DESC_RE = /^Reversal of journal\s+([0-9a-f-]{8,36})\s*:\s*(.*)$/i;

function translateGenericReason(raw: string): string {
	const cleaned = raw.trim();
	const lower = cleaned.toLowerCase();
	if (!cleaned || lower === 'correction') return 'Koreksi pencatatan transaksi';
	if (lower.includes('deleted via') || lower.includes('user requested deletion') || lower === 'delete') {
		return 'Penghapusan data transaksi';
	}
	if (lower.includes('edit') || lower.includes('update') || lower.includes('ubah') || lower.includes('koreksi')) {
		return 'Perubahan rincian transaksi';
	}
	if (lower.includes('cancel') || lower.includes('batal')) {
		return 'Pembatalan transaksi';
	}
	return cleaned;
}

/**
 * Menerjemahkan keterangan teknis `Reversal of journal <uuid>: ...` menjadi bahasa bisnis
 * yang mudah dipahami owner (membedakan koreksi, hapus data, batal pelunasan utang/piutang, atau batal jadwal).
 */
export function formatJournalBusinessDisplay(
	journal: JournalRecord,
	allJournals: JournalRecord[]
): JournalBusinessDisplay {
	const isReversal = journal.kind === 'reversal' || REVERSAL_DESC_RE.test(journal.description || '');
	if (!isReversal) {
		return {
			title: journal.description,
			badgeLabel: journal.is_reversed ? 'Dibatalkan' : null,
			badgeTone: journal.is_reversed ? 'rose' : null,
			subNote: null
		};
	}

	const match = (journal.description || '').match(REVERSAL_DESC_RE);
	const origId = match?.[1] || '';
	const rawReason = (match?.[2] || '').trim();
	const original = origId ? allJournals.find((x) => x.id === origId) : undefined;

	const accountBlob = (journal.lines || [])
		.map((l) => `${l.account_code} ${l.account_name}`)
		.join(' ')
		.toLowerCase();
	const contextBlob = `${rawReason} ${original?.description || ''} ${accountBlob}`.toLowerCase();

	let badgeLabel = 'Hapus / Batal Transaksi';
	let badgeTone: 'slate' | 'amber' | 'rose' | 'indigo' = 'slate';
	let actionPrefix = 'Pembatalan transaksi';

	if (/(utang|hutang|2-101|pelunasan|cicilan)/.test(contextBlob)) {
		badgeLabel = 'Batal Pelunasan Utang';
		badgeTone = 'indigo';
		actionPrefix = 'Pembatalan catatan utang';
	} else if (/(piutang|1-103)/.test(contextBlob)) {
		badgeLabel = 'Batal Catatan Piutang';
		badgeTone = 'indigo';
		actionPrefix = 'Pembatalan catatan piutang';
	} else if (/(jadwal|booking|reservasi|pesanan|janji)/.test(contextBlob)) {
		badgeLabel = 'Pembatalan Penjadwalan';
		badgeTone = 'amber';
		actionPrefix = 'Pembatalan jadwal/pesanan';
	} else if (/(edit|update|ubah|koreksi|revisi|perbaikan|correction)/.test(rawReason.toLowerCase())) {
		badgeLabel = 'Koreksi Transaksi';
		badgeTone = 'amber';
		actionPrefix = 'Koreksi transaksi';
	}

	const readableReason = translateGenericReason(rawReason);
	const title = original?.description
		? `${actionPrefix}: ${original.description}`
		: `${actionPrefix} — ${readableReason}`;

	const subNote = original?.journal_number
		? `Penyesuaian atas ${original.journal_number}`
		: origId
			? `Penyesuaian pencatatan`
			: null;

	return {
		title,
		badgeLabel,
		badgeTone,
		subNote
	};
}
