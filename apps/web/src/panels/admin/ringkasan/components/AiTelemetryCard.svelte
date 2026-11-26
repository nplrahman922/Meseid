<script lang="ts">
	import type { AdminOverviewAiStats } from '../ringkasan.types';
	import { formatCompactNumber, formatIdr, formatUsd } from '../ringkasan-api.service';

	interface Props {
		ai: AdminOverviewAiStats | null;
		periodLabel?: string;
		loading?: boolean;
		onOpenTokenTab?: () => void;
	}

	let { ai, periodLabel = 'Hari Ini', loading = false, onOpenTokenTab }: Props = $props();

	let errorRatePct = $derived(
		ai && ai.requestsCount > 0
			? ((ai.failedRequestsCount / ai.requestsCount) * 100).toFixed(1)
			: '0.0'
	);

	let maxDailyRequests = $derived(
		ai && ai.dailyTrend.length > 0
			? Math.max(1, ...ai.dailyTrend.map((d) => d.requestsCount))
			: 1
	);

	function shortDate(dateKey: string): string {
		const parts = dateKey.split('-');
		if (parts.length !== 3) return dateKey;
		return `${parts[2]}/${parts[1]}`;
	}
</script>

<section aria-label="Telemetri AI dan Top Model" class="bg-white rounded-2xl border border-[#E5E7EB] p-5 space-y-5">
	<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
		<div>
			<h2 class="text-sm font-intel font-semibold text-[#111111]">
				Rincian Pemakaian AI, Biaya Provider &amp; Top Model
			</h2>
			<p class="text-xs font-inter text-[#6B7280] mt-0.5">
				Agregat telemetri AI ({periodLabel}) — perbandingan modal riil provider vs kredit USD yang dibebankan ke tenant.
			</p>
		</div>
		{#if onOpenTokenTab}
			<button
				type="button"
				onclick={onOpenTokenTab}
				class="inline-flex items-center gap-1 self-start sm:self-auto text-xs font-inter font-medium text-[#0E6B2B] hover:underline cursor-pointer shrink-0"
			>
				<span>Detail Token &amp; Biaya</span>
				<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" /></svg>
			</button>
		{/if}
	</div>

	{#if loading && !ai}
		<div class="h-44 rounded-xl bg-neutral-100 animate-pulse"></div>
	{:else if ai}
		<!-- Ringkasan Bar Metrik AI -->
		<div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
			<div class="rounded-xl bg-[#FAFAFA] border border-[#E5E7EB] p-3 space-y-1">
				<div class="text-[11px] font-inter text-[#6B7280]">Distribusi Request</div>
				<div class="text-sm font-intel font-semibold text-[#111111]">
					{ai.chatRequestsCount.toLocaleString('id-ID')} chat · {ai.guardrailRequestsCount.toLocaleString('id-ID')} audit
				</div>
				<div class="text-[11px] font-inter {ai.failedRequestsCount > 0 ? 'text-red-600' : 'text-[#0E6B2B]'}">
					Error rate: {errorRatePct}% ({ai.failedRequestsCount} gagal)
				</div>
			</div>

			<div class="rounded-xl bg-[#FAFAFA] border border-[#E5E7EB] p-3 space-y-1">
				<div class="text-[11px] font-inter text-[#6B7280]">Input vs Output Token</div>
				<div class="text-sm font-intel font-semibold text-[#111111]">
					{formatCompactNumber(ai.inputTokens)} in · {formatCompactNumber(ai.outputTokens)} out
				</div>
				<div class="text-[11px] font-inter text-[#6B7280]">
					Total: {ai.totalTokens.toLocaleString('id-ID')} token
				</div>
			</div>

			<div class="rounded-xl bg-[#FAFAFA] border border-[#E5E7EB] p-3 space-y-1">
				<div class="text-[11px] font-inter text-[#6B7280]">Modal Provider vs Tagihan</div>
				<div class="text-sm font-intel font-semibold text-[#111111]">
					{formatUsd(ai.providerCostUsd)} / {formatUsd(ai.billedCostUsd)}
				</div>
				<div class="text-[11px] font-inter text-[#6B7280]">
					{formatIdr(ai.providerCostUsd * ai.fxRateIdr)} / {formatIdr(ai.billedCostUsd * ai.fxRateIdr)}
				</div>
			</div>

			<div class="rounded-xl bg-[#E8F9E6]/60 border border-[#1ED10E]/30 p-3 space-y-1">
				<div class="text-[11px] font-inter text-[#0E6B2B]">Estimasi Margin AI</div>
				<div class="text-sm font-intel font-semibold {ai.marginUsd >= 0 ? 'text-[#0E6B2B]' : 'text-red-600'}">
					{formatUsd(ai.marginUsd)} ({formatIdr(ai.marginUsd * ai.fxRateIdr)})
				</div>
				<div class="text-[11px] font-inter text-[#4B5563]">
					Rata-rata latensi: <strong>{ai.avgLatencyMs} ms</strong>
				</div>
			</div>
		</div>

		<!-- Grafik Tren Harian + Tabel Top Model -->
		<div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
			<!-- Tren Harian -->
			<div class="lg:col-span-5 rounded-xl border border-[#E5E7EB] p-4 space-y-3 flex flex-col justify-between">
				<div class="flex items-center justify-between gap-2">
					<h3 class="text-xs font-intel font-semibold text-[#111111]">Tren Request Harian (WIB)</h3>
					<span class="text-[11px] font-inter text-[#9CA3AF]">{ai.dailyTrend.length} hari tercatat</span>
				</div>

				{#if ai.dailyTrend.length === 0}
					<div class="py-10 text-center text-xs font-inter text-[#9CA3AF]">
						Belum ada trafik AI pada rentang waktu ini.
					</div>
				{:else}
					<div class="flex items-end gap-2 h-36 pt-4">
						{#each ai.dailyTrend.slice(-10) as pt}
							{@const heightPct = Math.max(8, Math.round((pt.requestsCount / maxDailyRequests) * 100))}
							<div
								class="flex-1 flex flex-col items-center gap-1.5 h-full justify-end group"
								title={`${pt.date}: ${pt.requestsCount} req · ${formatCompactNumber(pt.totalTokens)} tok · Modal ${formatUsd(pt.providerCostUsd)}`}
							>
								<span class="text-[10px] font-inter font-medium text-[#4B5563] group-hover:text-[#0E6B2B]">
									{pt.requestsCount}
								</span>
								<div class="w-full max-w-8 rounded-t-lg bg-[#0E6B2B]/85 group-hover:bg-[#1ED10E] transition-colors" style="height: {heightPct}%;"></div>
								<span class="text-[10px] font-inter text-[#9CA3AF]">{shortDate(pt.date)}</span>
							</div>
						{/each}
					</div>
				{/if}
			</div>

			<!-- Top Models -->
			<div class="lg:col-span-7 rounded-xl border border-[#E5E7EB] overflow-hidden">
				<div class="px-4 py-3 bg-[#FAFAFA] border-b border-[#E5E7EB] flex items-center justify-between">
					<h3 class="text-xs font-intel font-semibold text-[#111111]">Top Model AI Terpakai</h3>
					<span class="text-[11px] font-inter text-[#9CA3AF]">Urut berdasarkan volume request</span>
				</div>
				{#if ai.topModels.length === 0}
					<div class="p-6 text-center text-xs font-inter text-[#9CA3AF]">
						Belum ada pemanggilan model AI pada periode ini.
					</div>
				{:else}
					<div class="overflow-x-auto">
						<table class="w-full text-left border-collapse text-xs font-inter">
							<thead>
								<tr class="border-b border-[#E5E7EB] text-[11px] text-[#6B7280] bg-white">
									<th class="py-2.5 px-3 font-medium">Model</th>
									<th class="py-2.5 px-3 font-medium text-right">Req</th>
									<th class="py-2.5 px-3 font-medium text-right">Token</th>
									<th class="py-2.5 px-3 font-medium text-right">Latensi</th>
									<th class="py-2.5 px-3 font-medium text-right">Modal / Tagihan</th>
								</tr>
							</thead>
							<tbody class="divide-y divide-[#F3F4F6]">
								{#each ai.topModels as m}
									<tr class="hover:bg-[#FAFAFA]">
										<td class="py-2.5 px-3 font-medium text-[#111111] max-w-[190px] truncate" title={m.model}>
											{m.model}
										</td>
										<td class="py-2.5 px-3 text-right text-[#374151]">{m.requestsCount.toLocaleString('id-ID')}</td>
										<td class="py-2.5 px-3 text-right text-[#374151]">{formatCompactNumber(m.totalTokens)}</td>
										<td class="py-2.5 px-3 text-right text-[#6B7280]">{m.avgLatencyMs} ms</td>
										<td class="py-2.5 px-3 text-right whitespace-nowrap">
											<span class="text-[#111111]">{formatUsd(m.providerCostUsd)}</span>
											<span class="text-[#9CA3AF]"> / </span>
											<span class="text-[#0E6B2B] font-medium">{formatUsd(m.billedCostUsd)}</span>
										</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				{/if}
			</div>
		</div>
	{/if}
</section>
