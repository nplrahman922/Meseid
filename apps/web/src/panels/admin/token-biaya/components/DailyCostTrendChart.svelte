<script lang="ts">
	import type { AdminTokenDailyTrendPoint } from '../token-biaya.types';
	import { formatShortDayLabel } from '../token-biaya-api.service';
	import { formatCompactNumber, formatIdr, formatUsd } from '../../ringkasan/ringkasan-api.service';

	interface Props {
		trend: AdminTokenDailyTrendPoint[];
		fxRateIdr: number;
		loading?: boolean;
	}

	let { trend, fxRateIdr, loading = false }: Props = $props();

	let chartMode = $state<'cost' | 'tokens'>('cost');

	let maxCost = $derived(
		Math.max(
			0.0001,
			...trend.map((d) => Math.max(d.providerCostUsd, d.billedCostUsd, d.walletDeductedUsd))
		)
	);

	let maxTokens = $derived(Math.max(1, ...trend.map((d) => d.totalTokens)));

	function barPct(val: number, maxVal: number): number {
		if (val <= 0 || maxVal <= 0) return 0;
		return Math.max(6, Math.min(100, Math.round((val / maxVal) * 100)));
	}
</script>

<section class="rounded-2xl bg-white border border-[#E4E6E2] p-5 shadow-2xs space-y-4">
	<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
		<div>
			<h2 class="text-sm font-inter font-semibold text-[#1F2421]">
				Tren Harian Biaya AI & Volume Token
			</h2>
			<p class="text-xs font-inter text-[#6B726D] mt-0.5">
				Perbandingan harian biaya modal provider, nilai tertagih, serta pemotongan kredit dompet pelanggan (WIB).
			</p>
		</div>

		<div class="inline-flex items-center p-1 rounded-xl bg-[#F7F8F6] border border-[#E4E6E2] self-start sm:self-auto">
			<button
				type="button"
				onclick={() => (chartMode = 'cost')}
				class="px-3 py-1 text-xs font-inter rounded-lg cursor-pointer transition-colors {chartMode === 'cost'
					? 'bg-[#1B4332] text-white font-medium'
					: 'text-[#4B5563] hover:bg-[#F4F5F3]'}"
			>
				Biaya (USD/IDR)
			</button>
			<button
				type="button"
				onclick={() => (chartMode = 'tokens')}
				class="px-3 py-1 text-xs font-inter rounded-lg cursor-pointer transition-colors {chartMode === 'tokens'
					? 'bg-[#1B4332] text-white font-medium'
					: 'text-[#4B5563] hover:bg-[#F4F5F3]'}"
			>
				Token & Request
			</button>
		</div>
	</div>

	{#if loading && trend.length === 0}
		<div class="h-44 rounded-xl bg-[#F7F8F6] animate-pulse"></div>
	{:else if trend.length === 0}
		<div class="rounded-xl bg-[#F7F8F6] border border-dashed border-[#E4E6E2] py-10 text-center text-xs font-inter text-[#6B726D]">
			Belum ada data telemetri AI pada periode dan filter yang dipilih.
		</div>
	{:else}
		<!-- Legend -->
		<div class="flex flex-wrap items-center gap-4 text-[11px] font-inter text-[#4B5563]">
			{#if chartMode === 'cost'}
				<span class="inline-flex items-center gap-1.5">
					<span class="w-2.5 h-2.5 rounded-xs bg-[#374151]"></span>
					Modal Provider
				</span>
				<span class="inline-flex items-center gap-1.5">
					<span class="w-2.5 h-2.5 rounded-xs bg-[#1B4332]"></span>
					Nilai Tertagih
				</span>
				<span class="inline-flex items-center gap-1.5">
					<span class="w-2.5 h-2.5 rounded-xs bg-[#1B4332]"></span>
					Potong Wallet Pro
				</span>
			{:else}
				<span class="inline-flex items-center gap-1.5">
					<span class="w-2.5 h-2.5 rounded-xs bg-[#1B4332]"></span>
					Total Token
				</span>
				<span class="inline-flex items-center gap-1.5">
					<span class="w-2.5 h-2.5 rounded-xs bg-[#1B4332]"></span>
					Output Token
				</span>
			{/if}
		</div>

		<!-- Bar Chart Container -->
		<div class="overflow-x-auto pb-1">
			<div class="flex items-end gap-3 min-w-[420px] h-48 pt-4 px-2 border-b border-[#E4E6E2]">
				{#each trend as day (day.date)}
					<div class="flex-1 min-w-[54px] flex flex-col items-center gap-2 h-full justify-end group">
						<div class="w-full flex items-end justify-center gap-1 h-36">
							{#if chartMode === 'cost'}
								<div
									title="Modal {day.date}: {formatUsd(day.providerCostUsd, 5)} ({formatIdr(day.providerCostUsd * fxRateIdr)})"
									class="w-3 sm:w-3.5 rounded-t bg-[#374151]/85 transition-all"
									style="height: {barPct(day.providerCostUsd, maxCost)}%;"
								></div>
								<div
									title="Tertagih {day.date}: {formatUsd(day.billedCostUsd, 5)} ({formatIdr(day.billedCostUsd * fxRateIdr)})"
									class="w-3 sm:w-3.5 rounded-t bg-[#1B4332] transition-all"
									style="height: {barPct(day.billedCostUsd, maxCost)}%;"
								></div>
								<div
									title="Potong Wallet {day.date}: {formatUsd(day.walletDeductedUsd, 5)}"
									class="w-3 sm:w-3.5 rounded-t bg-[#1B4332] transition-all"
									style="height: {barPct(day.walletDeductedUsd, maxCost)}%;"
								></div>
							{:else}
								<div
									title="Total Token {day.date}: {day.totalTokens.toLocaleString('id-ID')} ({day.requestsCount} req)"
									class="w-4 sm:w-5 rounded-t bg-[#1B4332] transition-all"
									style="height: {barPct(day.totalTokens, maxTokens)}%;"
								></div>
								<div
									title="Output Token {day.date}: {day.outputTokens.toLocaleString('id-ID')}"
									class="w-3 sm:w-3.5 rounded-t bg-[#1B4332] transition-all"
									style="height: {barPct(day.outputTokens, maxTokens)}%;"
								></div>
							{/if}
						</div>

						<div class="text-center leading-tight">
							<div class="text-[10px] font-inter font-medium text-[#374151]">
								{formatShortDayLabel(day.date)}
							</div>
							<div class="text-[9px] font-inter text-[#6B726D]">
								{#if chartMode === 'cost'}
									{formatUsd(day.billedCostUsd, 3)}
								{:else}
									{formatCompactNumber(day.totalTokens)}
								{/if}
							</div>
							{#if day.errorCount > 0}
								<div class="text-[9px] font-inter text-red-600 font-medium">
									{day.errorCount} err
								</div>
							{/if}
						</div>
					</div>
				{/each}
			</div>
		</div>
	{/if}
</section>
