<script lang="ts">
	import type { WeeklyFinanceSummary } from '../beranda.types';

	interface Props {
		summary?: WeeklyFinanceSummary | null;
		loading?: boolean;
		onViewFinance?: () => void;
	}

	let {
		summary = null,
		loading = false,
		onViewFinance
	}: Props = $props();

	function formatRupiah(val: number): string {
		const abs = Math.abs(Math.round(val));
		return `${val < 0 ? '-Rp ' : 'Rp '}${abs.toLocaleString('id-ID')}`;
	}

	const days = $derived(
		summary?.days || [
			{ date: '', dayCode: 'Sen', income: 0, expense: 0 },
			{ date: '', dayCode: 'Sel', income: 0, expense: 0 },
			{ date: '', dayCode: 'Rab', income: 0, expense: 0 },
			{ date: '', dayCode: 'Kam', income: 0, expense: 0 },
			{ date: '', dayCode: 'Jum', income: 0, expense: 0 },
			{ date: '', dayCode: 'Sab', income: 0, expense: 0 },
			{ date: '', dayCode: 'Min', income: 0, expense: 0 }
		]
	);

	const maxPeak = $derived(
		Math.max(
			1,
			...days.map((d) => Math.max(d.income || 0, d.expense || 0))
		)
	);

	const hasAnyFlow = $derived(
		days.some((d) => (d.income || 0) > 0 || (d.expense || 0) > 0)
	);

	function getBarHeight(val: number): string {
		if (!val || val <= 0) return '4px';
		const pct = Math.max(12, Math.round((val / maxPeak) * 100));
		return `${pct}%`;
	}
</script>

<div class="bg-[#FAF9F6] rounded-2xl border border-[#E5E5DF] p-5 sm:p-6 space-y-5 flex flex-col justify-between">
	<div class="flex items-start justify-between gap-2">
		<div class="space-y-1">
			<h2 class="text-base font-inter font-semibold text-[#1F2421]">
				Arus kas minggu ini
			</h2>
			<p class="text-xs font-inter text-[#6B726D]">
				{summary?.periodLabel || 'Senin–Minggu berjalan'}
			</p>
		</div>
		{#if summary}
			<span class="text-[11px] font-inter font-medium px-2.5 py-0.5 rounded-full {summary.surplus >= 0 ? 'bg-[#EAEFE9] text-[#1D5E37]' : 'bg-[#FEF2F2] text-[#B91C1C]'}">
				{summary.surplus >= 0 ? 'Surplus' : 'Defisit'}
			</span>
		{/if}
	</div>

	{#if loading && !summary}
		<div class="h-44 rounded-xl bg-[#F3F3EE] animate-pulse"></div>
	{:else}
		<div class="space-y-1">
			<div class="text-2xl sm:text-3xl font-inter font-normal text-[#1F2421] tabular-nums">
				{formatRupiah(summary?.surplus ?? 0)}
			</div>
			<p class="text-xs font-inter text-[#6B726D]">
				Masuk {formatRupiah(summary?.totalIncome ?? 0)} · Keluar {formatRupiah(summary?.totalExpense ?? 0)}
			</p>
		</div>

		<div class="space-y-2 pt-1">
			<div class="h-24 w-full flex items-end justify-between gap-2 px-1 border-b border-[#E5E5DF]">
				{#each days as d (d.dayCode)}
					<div class="flex-1 h-full flex flex-col justify-end items-center">
						<div
							class="w-full max-w-[26px] rounded-t-md transition-all duration-300 {d.income > 0 ? 'bg-[#5E9375]' : d.expense > 0 ? 'bg-[#E5A3A3]' : 'bg-[#E5E5DF]'}"
							style="height: {getBarHeight(d.income > 0 ? d.income : d.expense)};"
							title="{d.dayCode}: Masuk {formatRupiah(d.income)} · Keluar {formatRupiah(d.expense)}"
						></div>
					</div>
				{/each}
			</div>

			<div class="w-full flex justify-between gap-2 px-1 text-center text-xs font-inter text-[#6B726D]">
				{#each days as d (d.dayCode)}
					<div class="flex-1">{d.dayCode}</div>
				{/each}
			</div>
		</div>

		{#if !hasAnyFlow}
			<p class="text-xs font-inter text-[#6B726D]">
				Belum ada mutasi kas tercatat pada minggu ini. Catat lewat chat WhatsApp/Telegram atau menu Keuangan.
			</p>
		{/if}
	{/if}

	<div>
		<button
			type="button"
			onclick={onViewFinance}
			class="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-inter font-medium text-[#1F2421] bg-white border border-[#DCDCD5] rounded-xl hover:bg-[#F1F1EB] transition-colors cursor-pointer"
		>
			<span>Lihat Keuangan</span>
			<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<line x1="5" y1="12" x2="19" y2="12" />
				<polyline points="12 5 19 12 12 19" />
			</svg>
		</button>
	</div>
</div>
