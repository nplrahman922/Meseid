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

<div class="flex flex-wrap items-center gap-x-7 gap-y-2.5 border-b border-[#E5E5DF] pt-1 pb-3 text-xs sm:text-sm font-inter">
	{#each tabs as tab}
		<button
			type="button"
			onclick={() => onSelectTab?.(tab.id)}
			class="px-1 py-1.5 whitespace-nowrap transition-colors cursor-pointer {activeTab === tab.id || (tab.id === 'laporan' && activeTab === 'neraca')
				? 'border-b-2 border-[#1D5E37] text-[#1D5E37] font-semibold'
				: 'text-[#6B726D] hover:text-[#1F2421]'}"
		>
			{tab.label}
		</button>
	{/each}
</div>
