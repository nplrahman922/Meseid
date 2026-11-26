<script lang="ts">
	import type {
		AdminFeatureBreakdownRow,
		AdminModelTelemetryRow
	} from '../token-biaya.types';
	import { getFeatureLabel } from '../token-biaya-api.service';
	import { formatCompactNumber, formatIdr, formatUsd } from '../../ringkasan/ringkasan-api.service';

	interface Props {
		models: AdminModelTelemetryRow[];
		byFeature: AdminFeatureBreakdownRow[];
		fxRateIdr: number;
		loading?: boolean;
	}

	let { models, byFeature, fxRateIdr, loading = false }: Props = $props();
</script>

<section class="rounded-2xl bg-white border border-[#E5E7EB] shadow-2xs overflow-hidden space-y-4">
	<div class="px-5 pt-5 space-y-3">
		<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
			<div>
				<h2 class="text-sm font-intel font-semibold text-[#111111]">
					Performa, Biaya & Error Rate per Model AI
				</h2>
				<p class="text-xs font-inter text-[#6B7280] mt-0.5">
					Rincian biaya modal vs tertagih, konsumsi token input/output, latensi Avg/P95, serta tingkat kegagalan per model & fitur.
				</p>
			</div>
			<span class="text-xs font-inter text-[#6B7280]">
				{models.length} kombinasi model · fitur
			</span>
		</div>

		{#if byFeature.length > 0}
			<div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
				{#each byFeature as feat (feat.feature)}
					<div class="rounded-xl bg-[#FAFAFA] border border-[#E5E7EB] p-3 text-xs font-inter">
						<div class="flex items-center justify-between gap-1">
							<span class="font-medium text-[#111111] truncate">{getFeatureLabel(feat.feature)}</span>
							<span class="text-[10px] font-medium text-[#0E6B2B]">{feat.costSharePct}%</span>
						</div>
						<div class="text-[11px] text-[#4B5563] mt-1">
							{feat.requestsCount.toLocaleString('id-ID')} req · {formatCompactNumber(feat.totalTokens)} tok
						</div>
						<div class="text-[11px] text-[#6B7280] mt-0.5">
							Modal {formatUsd(feat.providerCostUsd, 4)} · {feat.avgLatencyMs} ms
						</div>
					</div>
				{/each}
			</div>
		{/if}
	</div>

	<div class="overflow-x-auto border-t border-[#E5E7EB]">
		<table class="w-full text-left border-collapse min-w-[880px]">
			<thead>
				<tr class="border-b border-[#E5E7EB] bg-[#FAFAFA] text-[11px] uppercase tracking-wider font-inter text-[#6B7280]">
					<th class="py-3 px-4 font-medium">Model & Fitur</th>
					<th class="py-3 px-3 font-medium text-right">Requests</th>
					<th class="py-3 px-3 font-medium text-right">Token (In / Out)</th>
					<th class="py-3 px-3 font-medium text-right">Modal Provider</th>
					<th class="py-3 px-3 font-medium text-right">Tertagih & Margin</th>
					<th class="py-3 px-3 font-medium text-right">Latensi (Avg / P95)</th>
					<th class="py-3 px-4 font-medium text-right">Error / Timeout</th>
				</tr>
			</thead>
			<tbody class="divide-y divide-[#F3F4F6] text-xs font-inter">
				{#if loading && models.length === 0}
					{#each Array(3) as _}
						<tr class="animate-pulse">
							<td colspan="7" class="py-4 px-4"><div class="h-4 w-full bg-[#F3F4F6] rounded"></div></td>
						</tr>
					{/each}
				{:else if models.length === 0}
					<tr>
						<td colspan="7" class="py-10 px-4 text-center text-sm text-[#6B7280]">
							Belum ada pemanggilan model AI pada periode ini.
						</td>
					</tr>
				{:else}
					{#each models as row (`${row.model}::${row.feature}`)}
						<tr class="hover:bg-[#FAFAFA] transition-colors">
							<td class="py-3 px-4 align-top">
								<div class="font-medium text-[#111111] break-all">{row.model}</div>
								<div class="flex flex-wrap items-center gap-1.5 mt-1">
									<span class="px-1.5 py-0.5 rounded text-[10px] font-medium bg-[#F3F4F6] text-[#374151]">
										{getFeatureLabel(row.feature)}
									</span>
									{#if row.isGuardrail}
										<span class="px-1.5 py-0.5 rounded text-[10px] font-medium bg-[#E8F9E6] text-[#0E6B2B]">
											Guardrail Validator
										</span>
									{/if}
									<span class="text-[10px] text-[#9CA3AF]">Pangsa {row.trafficSharePct}%</span>
								</div>
							</td>

							<td class="py-3 px-3 align-top text-right">
								<div class="font-medium text-[#111111]">
									{row.requestsCount.toLocaleString('id-ID')}
								</div>
								<div class="text-[10px] text-[#6B7280]">OK {row.okCount}</div>
							</td>

							<td class="py-3 px-3 align-top text-right">
								<div class="font-medium text-[#111111]">
									{formatCompactNumber(row.totalTokens)}
								</div>
								<div class="text-[10px] text-[#6B7280]">
									{formatCompactNumber(row.inputTokens)} / {formatCompactNumber(row.outputTokens)}
								</div>
							</td>

							<td class="py-3 px-3 align-top text-right">
								<div class="font-medium text-[#111111]">
									{formatUsd(row.providerCostUsd, 5)}
								</div>
								<div class="text-[10px] text-[#6B7280]">
									≈ {formatIdr(row.providerCostUsd * fxRateIdr)}
								</div>
							</td>

							<td class="py-3 px-3 align-top text-right">
								<div class="font-medium text-[#0E6B2B]">
									{formatUsd(row.billedCostUsd, 5)}
								</div>
								<div class="text-[10px] {row.marginUsd >= 0 ? 'text-[#0E6B2B]' : 'text-red-600'}">
									Margin {row.marginUsd >= 0 ? '+' : ''}{formatUsd(row.marginUsd, 5)}
								</div>
							</td>

							<td class="py-3 px-3 align-top text-right">
								<div class="font-medium {row.avgLatencyMs > 10000 ? 'text-amber-700' : 'text-[#111111]'}">
									{row.avgLatencyMs.toLocaleString('id-ID')} ms
								</div>
								<div class="text-[10px] text-[#6B7280]">
									P95: {row.p95LatencyMs.toLocaleString('id-ID')} ms
								</div>
							</td>

							<td class="py-3 px-4 align-top text-right">
								<span
									class="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border {row.errorRatePct > 5
										? 'bg-red-50 text-red-700 border-red-200'
										: row.errorRatePct > 0
											? 'bg-amber-50 text-amber-700 border-amber-200'
											: 'bg-[#E8F9E6] text-[#0E6B2B] border-[#1ED10E]/30'}"
								>
									{row.errorRatePct}%
								</span>
								{#if row.errorCount > 0 || row.timeoutCount > 0}
									<div class="text-[10px] text-red-600 mt-0.5">
										{row.errorCount} err · {row.timeoutCount} to
									</div>
								{/if}
							</td>
						</tr>
					{/each}
				{/if}
			</tbody>
		</table>
	</div>
</section>
