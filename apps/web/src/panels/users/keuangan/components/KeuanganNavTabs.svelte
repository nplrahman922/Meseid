<script lang="ts">
	import type { FinancialReportTab } from '../keuangan.types';

	interface Props {
		activeTab?: FinancialReportTab;
		onSelectTab?: (tab: FinancialReportTab) => void;
	}

	let { activeTab = 'jurnal', onSelectTab }: Props = $props();

	const tabs: Array<{ id: FinancialReportTab; label: string }> = [
		{ id: 'jurnal', label: 'Jurnal Umum' },
		{ id: 'laporan', label: 'Laba Rugi & Neraca' },
		{ id: 'buku-kas', label: 'Buku Kas' },
		{ id: 'utang-piutang', label: 'Utang / Piutang' },
		{ id: 'aset', label: 'Aset Tetap' },
		{ id: 'pajak', label: 'Helper SPT & NTPN' },
	];
</script>

<div class="flex flex-wrap items-center gap-x-7 gap-y-2.5 border-b border-[#E5E7EB] pt-1 pb-3 text-xs sm:text-sm font-intel">
	{#each tabs as tab}
		<button
			type="button"
			onclick={() => onSelectTab?.(tab.id)}
			class="px-1 py-1.5 whitespace-nowrap transition-colors cursor-pointer {activeTab === tab.id || (tab.id === 'laporan' && activeTab === 'neraca')
				? 'border-b-2 border-[#1ED10E] text-[#0E6B2B] font-semibold'
				: 'text-[#6B7280] hover:text-[#111111]'}"
		>
			{tab.label}
		</button>
	{/each}
</div>
