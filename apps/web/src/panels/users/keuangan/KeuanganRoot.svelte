<script lang="ts">
	import { onMount } from 'svelte';
	import KeuanganHeader from './components/KeuanganHeader.svelte';
	import KeuanganNavTabs from './components/KeuanganNavTabs.svelte';
	import KeuanganActionBar from './components/KeuanganActionBar.svelte';
	import JurnalUmumCard from './components/JurnalUmumCard.svelte';
	import JournalFormModal from './components/JournalFormModal.svelte';
	import BukuKasCard from './components/BukuKasCard.svelte';
	import SubledgerUtangPiutangCard from './components/SubledgerUtangPiutangCard.svelte';
	import LaporanKeuanganCard from './components/LaporanKeuanganCard.svelte';
	import AsetTetapCard from './components/AsetTetapCard.svelte';
	import SptPajakCard from './components/SptPajakCard.svelte';
	import {
		exportFinanceReport,
		fetchWorkspaceStatus,
		getDocumentDownloadUrl,
	} from '../dokumen/dokumen-api.service';
	import type { WorkspaceStatusPayload } from '../dokumen/dokumen.types';
	import {
		deleteJournal,
		fetchAccounts,
		fetchAssets,
		fetchFinanceReports,
		fetchJournals,
		fetchSubledger,
		fetchTaxSummary,
		verifyEvidence,
	} from './keuangan-api.service';
	import { subscribeDomains } from '../../../lib/realtime/refresh-store';
	import type {
		AccountOption,
		CashBookItem,
		FinanceReportsData,
		FinancialReportTab,
		FixedAssetRecord,
		JournalRecord,
		SubledgerRecord,
		TaxSummaryData,
	} from './keuangan.types';

	interface Props {
		businessName?: string;
		role?: string;
		dateText?: string;
	}

	let {
		businessName = 'Bisnis Saya',
		role = 'Owner',
		dateText = ''
	}: Props = $props();

	const now = new Date();
	const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
	const monthLast = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();

	let activeReportTab = $state<FinancialReportTab>('jurnal');
	let fromDate = $state(`${ym}-01`);
	let toDate = $state(`${ym}-${String(monthLast).padStart(2, '0')}`);
	let searchQuery = $state('');

	let loading = $state(true);
	let exporting = $state(false);
	let infoNotice = $state<string | null>(null);

	let accounts = $state<AccountOption[]>([]);
	let journals = $state<JournalRecord[]>([]);
	let subledgers = $state<SubledgerRecord[]>([]);
	let assets = $state<FixedAssetRecord[]>([]);
	let reports = $state<FinanceReportsData | null>(null);
	let taxSummary = $state<TaxSummaryData | null>(null);
	let workspaceStatus = $state<WorkspaceStatusPayload | null>(null);

	let journalModalOpen = $state(false);
	let editingJournal = $state<JournalRecord | null>(null);

	function showNotice(msg: string) {
		infoNotice = msg;
		setTimeout(() => {
			if (infoNotice === msg) infoNotice = null;
		}, 4000);
	}

	async function loadAllData(options?: { silent?: boolean }) {
		if (!options?.silent) loading = true;
		try {
			const [accRes, jRes, sRes, aRes, rRes, tRes, wsRes] = await Promise.all([
				fetchAccounts().catch(() => []),
				fetchJournals({ from: fromDate, to: toDate, q: searchQuery || undefined, limit: 50 }),
				fetchSubledger({ q: searchQuery || undefined }),
				fetchAssets(toDate),
				fetchFinanceReports(fromDate, toDate),
				fetchTaxSummary(Number(toDate.slice(0, 4))),
				fetchWorkspaceStatus().catch(() => null),
			]);
			accounts = accRes;
			journals = jRes.items || [];
			subledgers = sRes.items || [];
			assets = aRes.items || [];
			reports = rRes;
			taxSummary = tRes;
			if (wsRes) workspaceStatus = wsRes;
		} catch (e: any) {
			if (!options?.silent) {
				showNotice(e?.message || 'Gagal memuat data pembukuan.');
			}
		} finally {
			if (!options?.silent) loading = false;
		}
	}

	let cashBookItems = $derived<CashBookItem[]>(
		journals.flatMap((j) =>
			j.lines
				.filter((l) => l.is_cash)
				.map((l) => ({
					id: l.id,
					date: j.tx_date,
					refCode: j.journal_number,
					description: j.description,
					type: l.debit > 0 ? ('masuk' as const) : ('keluar' as const),
					amount: l.debit > 0 ? l.debit : l.credit,
					isSelected: false,
				}))
		)
	);

	async function handleExport(format: 'pdf' | 'xlsx') {
		exporting = true;
		try {
			const res = await exportFinanceReport({ periodStart: fromDate, periodEnd: toDate, format });
			showNotice(`Laporan ${format.toUpperCase()} (${res.fileName}) berhasil dibuat.`);
			window.open(getDocumentDownloadUrl(res.documentId, res.versionNo), '_blank');
		} catch (e: any) {
			showNotice(e?.message || 'Gagal mengekspor laporan.');
		} finally {
			exporting = false;
		}
	}

	async function handleReverse(journal: JournalRecord) {
		if (!confirm(`Batalkan transaksi ${journal.journal_number} (${journal.description}) dengan membuat jurnal pembalik?`)) {
			return;
		}
		try {
			await deleteJournal(journal.id);
			showNotice(`Jurnal pembalik untuk ${journal.journal_number} telah dicatat.`);
			await loadAllData();
		} catch (e: any) {
			showNotice(e?.message || 'Gagal membalik jurnal.');
		}
	}

	async function handleVerifyEvidence(evidenceId: string) {
		try {
			await verifyEvidence(evidenceId, 'verified_by_owner');
			showNotice('Bukti transaksi ditandai terverifikasi oleh Owner.');
			await loadAllData();
		} catch (e: any) {
			showNotice(e?.message || 'Gagal memverifikasi bukti.');
		}
	}

	onMount(() => {
		loadAllData();
		return subscribeDomains(['keuangan', 'dokumen'], () => loadAllData({ silent: true }));
	});
</script>

<div class="w-full max-w-5xl mx-auto space-y-7 pb-14">
	{#if infoNotice}
		<div class="fixed bottom-6 right-6 z-50 max-w-sm flex items-start justify-between gap-3 px-4 py-3 bg-white border border-[#C6F0C2] text-[#0E6B2B] text-xs font-intel rounded-xl shadow-lg">
			<span>{infoNotice}</span>
			<button type="button" onclick={() => (infoNotice = null)} class="font-bold cursor-pointer">✕</button>
		</div>
	{/if}

	<KeuanganHeader {businessName} {role} {dateText} />

	{#if workspaceStatus?.binding?.binding_status === 'connected'}
		<div class="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-[#F0FDF4] border border-[#DCFCE7] text-xs text-[#166534]">
			<span>
				Tersinkron otomatis dengan Google Drive: <strong>Drive Saya / Meseid / {workspaceStatus.businessName}</strong>
			</span>
			<div class="flex flex-wrap items-center gap-2 font-medium">
				{#if workspaceStatus.binding.drive_root_folder_id}
					<a href="https://drive.google.com/drive/folders/{workspaceStatus.binding.drive_root_folder_id}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 hover:underline hover:text-[#0E6B2B]">
						<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
							<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
						</svg>
						<span>Buka Folder Drive</span>
						<svg class="w-3 h-3 shrink-0 opacity-70" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
							<line x1="7" y1="17" x2="17" y2="7" />
							<polyline points="7 7 17 7 17 17" />
						</svg>
					</a>
				{/if}
				{#if workspaceStatus.binding.sheet_01_id}
					<span>·</span>
					<a href="https://docs.google.com/spreadsheets/d/{workspaceStatus.binding.sheet_01_id}/edit" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 hover:underline hover:text-[#0E6B2B]">
						<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
							<rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
							<line x1="3" y1="9" x2="21" y2="9" />
							<line x1="9" y1="9" x2="9" y2="21" />
						</svg>
						<span>01 Kas &amp; Jurnal</span>
						<svg class="w-3 h-3 shrink-0 opacity-70" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
							<line x1="7" y1="17" x2="17" y2="7" />
							<polyline points="7 7 17 7 17 17" />
						</svg>
					</a>
				{/if}
				{#if workspaceStatus.binding.sheet_03_id}
					<span>·</span>
					<a href="https://docs.google.com/spreadsheets/d/{workspaceStatus.binding.sheet_03_id}/edit" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 hover:underline hover:text-[#0E6B2B]">
						<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
							<rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
							<line x1="3" y1="9" x2="21" y2="9" />
							<line x1="9" y1="9" x2="9" y2="21" />
						</svg>
						<span>03 Laporan</span>
						<svg class="w-3 h-3 shrink-0 opacity-70" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
							<line x1="7" y1="17" x2="17" y2="7" />
							<polyline points="7 7 17 7 17 17" />
						</svg>
					</a>
				{/if}
			</div>
		</div>
	{/if}

	<KeuanganNavTabs
		activeTab={activeReportTab}
		onSelectTab={(tab) => (activeReportTab = tab)}
	/>

	<KeuanganActionBar
		bind:fromDate
		bind:toDate
		bind:searchQuery
		{exporting}
		onApplyFilter={() => loadAllData()}
		onAddTransaction={() => {
			editingJournal = null;
			journalModalOpen = true;
		}}
		onExportExcel={() => handleExport('xlsx')}
		onExportPdf={() => handleExport('pdf')}
	/>

	{#if activeReportTab === 'jurnal'}
		<JurnalUmumCard
			{journals}
			{loading}
			onEdit={(j) => {
				editingJournal = j;
				journalModalOpen = true;
			}}
			onReverse={handleReverse}
			onVerifyEvidence={handleVerifyEvidence}
		/>
	{:else if activeReportTab === 'laporan' || activeReportTab === 'neraca' || activeReportTab === 'buku-besar'}
		<LaporanKeuanganCard {reports} {loading} />
	{:else if activeReportTab === 'buku-kas'}
		<BukuKasCard items={cashBookItems} finalCashBalance={reports?.ratios?.cash_and_bank ?? 0} />
	{:else if activeReportTab === 'utang-piutang'}
		<SubledgerUtangPiutangCard
			items={subledgers}
			{loading}
			onMutated={async (msg) => {
				showNotice(msg);
				await loadAllData();
			}}
		/>
	{:else if activeReportTab === 'aset'}
		<AsetTetapCard
			items={assets}
			{loading}
			onMutated={async (msg) => {
				showNotice(msg);
				await loadAllData();
			}}
		/>
	{:else if activeReportTab === 'pajak'}
		<SptPajakCard
			{taxSummary}
			{loading}
			onMutated={async (msg) => {
				showNotice(msg);
				await loadAllData();
			}}
		/>
	{/if}
</div>

<JournalFormModal
	open={journalModalOpen}
	{accounts}
	{editingJournal}
	onClose={() => {
		journalModalOpen = false;
		editingJournal = null;
	}}
	onSaved={async (msg) => {
		showNotice(msg);
		await loadAllData();
	}}
/>
