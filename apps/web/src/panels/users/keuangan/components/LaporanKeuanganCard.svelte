<script lang="ts">
	import type { FinanceReportsData } from '../keuangan.types';

	interface Props {
		reports: FinanceReportsData | null;
		loading?: boolean;
	}

	let { reports = null, loading = false }: Props = $props();

	function fmtRp(n?: number | null): string {
		return `Rp ${Math.round(Number(n || 0)).toLocaleString('id-ID')}`;
	}
</script>

{#if loading}
	<div class="bg-white rounded-2xl border border-[#E5E7EB] p-6 text-center text-xs text-[#6B7280]">
		Menghitung Laba Rugi, Neraca, &amp; Rasio Keuangan...
	</div>
{:else if !reports}
	<div class="bg-white rounded-2xl border border-[#E5E7EB] p-6 text-center text-xs text-[#6B7280]">
		Data laporan belum tersedia.
	</div>
{:else}
	<div class="space-y-6">
		<!-- Ringkasan Kinerja & Rasio DER -->
		<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
			<div class="bg-white rounded-2xl border border-[#E5E7EB] p-4 space-y-1">
				<div class="text-xs text-[#6B7280]">Pendapatan ({reports.period.from}..{reports.period.to})</div>
				<div class="text-lg font-semibold text-[#111111]">{fmtRp(reports.incomeStatement?.totalRevenue)}</div>
			</div>
			<div class="bg-white rounded-2xl border border-[#E5E7EB] p-4 space-y-1">
				<div class="text-xs text-[#6B7280]">Total Beban</div>
				<div class="text-lg font-semibold text-[#111111]">{fmtRp(reports.incomeStatement?.totalExpense)}</div>
			</div>
			<div class="bg-white rounded-2xl border border-[#E5E7EB] p-4 space-y-1">
				<div class="text-xs text-[#6B7280]">Laba / (Rugi) Bersih</div>
				<div class="text-lg font-semibold {(reports.incomeStatement?.netProfit || 0) >= 0 ? 'text-[#0E6B2B]' : 'text-red-600'}">
					{fmtRp(reports.incomeStatement?.netProfit)}
				</div>
			</div>
			<div class="bg-white rounded-2xl border border-[#E5E7EB] p-4 space-y-1">
				<div class="text-xs text-[#6B7280]">Rasio Utang / Ekuitas (DER)</div>
				<div class="text-lg font-semibold text-[#111111]">
					{reports.ratios?.debt_to_equity_ratio !== null && reports.ratios?.debt_to_equity_ratio !== undefined
						? `${Number(reports.ratios.debt_to_equity_ratio).toFixed(2)}x`
						: '0.00x'}
				</div>
			</div>
		</div>

		<!-- Laba Rugi & Neraca -->
		<div class="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
			<div class="bg-white rounded-2xl border border-[#E5E7EB] p-5 space-y-3">
				<h3 class="text-sm font-semibold text-[#111111]">Laporan Laba Rugi (SAK EMKM)</h3>
				<div class="divide-y divide-[#F3F4F6] text-xs">
					{#each reports.incomeStatement?.items || [] as item}
						<div class="py-2 flex items-center justify-between gap-2">
							<span>{item.account_code} · {item.account_name}</span>
							<span class="font-mono font-medium">{fmtRp(item.amount)}</span>
						</div>
					{/each}
					<div class="pt-3 flex items-center justify-between font-semibold text-[#111111]">
						<span>Laba Bersih</span>
						<span class="font-mono">{fmtRp(reports.incomeStatement?.netProfit)}</span>
					</div>
				</div>
			</div>

			<div class="bg-white rounded-2xl border border-[#E5E7EB] p-5 space-y-3">
				<div class="flex items-center justify-between gap-2">
					<h3 class="text-sm font-semibold text-[#111111]">Neraca (per {reports.balanceSheet?.asOf})</h3>
					<span class="px-2 py-0.5 rounded-full text-[11px] font-medium {reports.balanceSheet?.isBalanced ? 'bg-[#E8F9E6] text-[#0E6B2B]' : 'bg-red-100 text-red-700'}">
						{reports.balanceSheet?.isBalanced ? 'Seimbang (A = L + E)' : 'Tidak Seimbang'}
					</span>
				</div>
				<div class="divide-y divide-[#F3F4F6] text-xs">
					{#each reports.balanceSheet?.items || [] as item}
						<div class="py-2 flex items-center justify-between gap-2">
							<span>{item.account_code} · {item.account_name}</span>
							<span class="font-mono font-medium">{fmtRp(item.amount)}</span>
						</div>
					{/each}
					<div class="pt-3 space-y-1 text-xs font-semibold text-[#111111]">
						<div class="flex justify-between">
							<span>Total Aset</span>
							<span class="font-mono">{fmtRp(reports.balanceSheet?.totalAssets)}</span>
						</div>
						<div class="flex justify-between">
							<span>Total Kewajiban + Ekuitas (termasuk 3900-LABA)</span>
							<span class="font-mono">{fmtRp(reports.balanceSheet?.liabilitiesAndEquity)}</span>
						</div>
					</div>
				</div>
			</div>
		</div>
	</div>
{/if}
