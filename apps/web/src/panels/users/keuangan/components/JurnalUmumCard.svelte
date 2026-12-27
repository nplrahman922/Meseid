<script lang="ts">
	import type { JournalRecord } from '../keuangan.types';
	import { formatJournalBusinessDisplay } from '../helpers/journal-display.helper';

	interface Props {
		journals: JournalRecord[];
		loading?: boolean;
		onEdit: (journal: JournalRecord) => void;
		onReverse: (journal: JournalRecord) => void;
		onVerifyEvidence: (evidenceId: string) => void;
	}

	let { journals = [], loading = false, onEdit, onReverse, onVerifyEvidence }: Props = $props();
	let hideCancelled = $state(false);

	let activeCount = $derived(journals.filter((j) => j.kind !== 'reversal' && !j.is_reversed).length);
	let cancelledPairCount = $derived(journals.filter((j) => j.is_reversed).length);
	let visibleJournals = $derived(
		hideCancelled ? journals.filter((j) => j.kind !== 'reversal' && !j.is_reversed) : journals
	);

	function formatRupiah(val: number): string {
		return `Rp ${Math.round(val).toLocaleString('id-ID')}`;
	}

	function getBadgeClass(tone: 'slate' | 'amber' | 'rose' | 'indigo' | null): string {
		if (tone === 'amber') return 'bg-amber-50 text-amber-800 border border-amber-200';
		if (tone === 'indigo') return 'bg-indigo-50 text-indigo-800 border border-indigo-200';
		if (tone === 'rose') return 'bg-red-50 text-red-700 border border-red-200';
		return 'bg-slate-100 text-slate-700 border border-slate-200';
	}
</script>

<div class="bg-[#FAF9F6] rounded-2xl border border-[#E5E5DF] p-5 sm:p-6 space-y-5 shadow-xs">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<div class="flex flex-wrap items-center gap-2.5">
			<h2 class="text-base sm:text-lg font-inter font-medium text-[#1F2421]">
				Jurnal Umum
			</h2>
			{#if journals.length > 0 && (cancelledPairCount > 0 || journals.some((j) => j.kind === 'reversal'))}
				<button
					type="button"
					onclick={() => (hideCancelled = !hideCancelled)}
					title={hideCancelled ? 'Tampilkan transaksi batal' : 'Sembunyikan transaksi batal'}
					aria-label={hideCancelled ? 'Tampilkan transaksi batal' : 'Sembunyikan transaksi batal'}
					class="inline-flex items-center justify-center p-1.5 rounded-full border transition-colors cursor-pointer {hideCancelled
						? 'bg-[#1D5E37] text-white border-[#1D5E37]'
						: 'bg-white text-[#4B5563] border-[#D1D5DB] hover:bg-[#FAF9F6] hover:text-[#1F2421]'}"
				>
					{#if hideCancelled}
						<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
							<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
							<path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
							<path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
							<line x1="1" y1="1" x2="23" y2="23" />
						</svg>
					{:else}
						<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
							<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
							<circle cx="12" cy="12" r="3" />
						</svg>
					{/if}
				</button>
			{/if}
		</div>
		<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-inter font-medium bg-[#EAEFE9] text-[#1D5E37] border border-[#D1E0D3]">
			<span class="w-1.5 h-1.5 rounded-full bg-[#1D5E37]"></span>
			{#if cancelledPairCount > 0}
				{activeCount} aktif · {cancelledPairCount} dibatalkan · Seimbang
			{:else}
				{journals.length} transaksi · Debit &amp; Kredit Seimbang
			{/if}
		</span>
	</div>

	{#if loading}
		<div class="py-6 text-center text-xs text-[#6B726D]">Memuat Jurnal Umum...</div>
	{:else if visibleJournals.length === 0}
		<div class="py-6 text-center text-xs text-[#6B726D]">
			{#if journals.length > 0 && hideCancelled}
				Semua transaksi pada rentang ini dibatalkan. Klik ikon mata di atas untuk menampilkannya.
			{:else}
				Belum ada transaksi pada rentang tanggal ini. Klik "+ Tambah Transaksi" atau catat langsung lewat bot WhatsApp/Telegram.
			{/if}
		</div>
	{:else}
		<div class="overflow-x-auto border-t border-[#E5E5DF] pt-2">
			<table class="w-full text-left text-xs font-inter">
				<thead class="text-[#6B726D] border-b border-[#E5E5DF]">
					<tr>
						<th class="py-2.5 px-2 font-normal">Tanggal &amp; Ref</th>
						<th class="py-2.5 px-2 font-normal">Keterangan</th>
						<th class="py-2.5 px-2 font-normal">Akun Debit</th>
						<th class="py-2.5 px-2 font-normal">Akun Kredit</th>
						<th class="py-2.5 px-2 font-normal text-right">Nominal</th>
						<th class="py-2.5 px-2 font-normal text-right">Aksi</th>
					</tr>
				</thead>
				<tbody class="divide-y divide-[#F3F3EE]">
					{#each visibleJournals as j (j.id)}
						{@const debitLine = j.lines?.find((l) => l.debit > 0)}
						{@const creditLine = j.lines?.find((l) => l.credit > 0)}
						{@const isReversal = j.kind === 'reversal'}
						{@const isReversed = Boolean(j.is_reversed)}
						{@const display = formatJournalBusinessDisplay(j, journals)}
						<tr class="{isReversal || isReversed ? 'bg-[#FAF9F6] opacity-80' : 'hover:bg-[#FAF9F6]'}">
							<td class="py-3 px-2 whitespace-nowrap">
								<div class="font-medium {isReversed ? 'text-[#6B726D] line-through' : 'text-[#1F2421]'}">{j.tx_date}</div>
								<div class="text-[11px] font-mono text-[#6B726D] flex flex-wrap items-center gap-1 mt-0.5">
									<span>{j.journal_number}</span>
									{#if display.badgeLabel}
										<span class="px-1.5 py-0.5 rounded font-sans font-medium text-[10px] {getBadgeClass(display.badgeTone)}">
											{display.badgeLabel}
										</span>
									{/if}
								</div>
							</td>
							<td class="py-3 px-2 max-w-xs">
								<div class="font-medium {isReversed ? 'line-through text-[#6B726D]' : 'text-[#1F2421]'}">
									{display.title}
								</div>
								<div class="text-[11px] text-[#6B726D]">
									via {j.channel}{#if display.subNote} · {display.subNote}{/if}
									{#if j.evidence_status === 'mismatch' && j.evidence_id && !isReversed && !isReversal}
										<button
											type="button"
											onclick={() => onVerifyEvidence(j.evidence_id!)}
											class="ml-1.5 text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded cursor-pointer hover:bg-amber-100"
										>
											Bukti Mismatch · Verifikasi
										</button>
									{/if}
								</div>
							</td>
							<td class="py-3 px-2 {isReversed ? 'text-[#8A918C]' : 'text-[#1F2421]'}">
								{debitLine ? `${debitLine.account_code} ${debitLine.account_name}` : '-'}
							</td>
							<td class="py-3 px-2 {isReversed ? 'text-[#8A918C]' : 'text-[#6B726D]'}">
								{creditLine ? `${creditLine.account_code} ${creditLine.account_name}` : '-'}
							</td>
							<td class="py-3 px-2 text-right font-mono font-medium {isReversed ? 'line-through text-[#8A918C]' : isReversal ? 'text-slate-600' : 'text-[#1F2421]'}">
								{isReversal ? `-${formatRupiah(j.total_amount)}` : formatRupiah(j.total_amount)}
							</td>
							<td class="py-3 px-2 text-right whitespace-nowrap">
								{#if !isReversal && !isReversed}
									<div class="inline-flex items-center justify-end gap-1">
										<button
											type="button"
											onclick={() => onEdit(j)}
											title="Edit transaksi"
											aria-label="Edit transaksi"
											class="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
										>
											<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
												<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
												<path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
											</svg>
										</button>
										<button
											type="button"
											onclick={() => onReverse(j)}
											title="Batalkan transaksi"
											aria-label="Batalkan transaksi"
											class="p-1.5 rounded-lg text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
										>
											<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
												<polyline points="3 6 5 6 21 6" />
												<path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
											</svg>
										</button>
									</div>
								{:else if isReversed}
									<span class="text-[11px] text-red-600/80 font-medium">Dibatalkan</span>
								{:else}
									<span class="text-[11px] text-slate-500">Jejak Audit</span>
								{/if}
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</div>
