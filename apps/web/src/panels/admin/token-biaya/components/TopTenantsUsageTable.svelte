<script lang="ts">
	import type { AdminTopTokenOwnerRow } from '../token-biaya.types';
	import { getPlanBadgeMeta } from '../../daftar-owner/daftar-owner-api.service';
	import { formatCompactNumber, formatIdr, formatUsd } from '../../ringkasan/ringkasan-api.service';

	interface Props {
		topOwners: AdminTopTokenOwnerRow[];
		fxRateIdr: number;
		loading?: boolean;
		onOpenDaftarOwner?: () => void;
	}

	let { topOwners, fxRateIdr, loading = false, onOpenDaftarOwner }: Props = $props();
</script>

<section class="rounded-2xl bg-white border border-[#E5E7EB] shadow-2xs overflow-hidden">
	<div class="px-5 py-4 border-b border-[#E5E7EB] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
		<div>
			<h2 class="text-sm font-intel font-semibold text-[#111111]">
				Peringkat Pemakaian AI Tertinggi per Tenant
			</h2>
			<p class="text-xs font-inter text-[#6B7280] mt-0.5">
				Deteksi dini lonjakan konsumsi token/biaya pada akun Gratis maupun Pro Unlimited (metadata agregat saja).
			</p>
		</div>

		{#if onOpenDaftarOwner}
			<button
				type="button"
				onclick={onOpenDaftarOwner}
				class="inline-flex items-center gap-1.5 self-start sm:self-auto px-3 py-1.5 rounded-lg bg-[#E8F9E6] text-[#0E6B2B] border border-[#1ED10E]/30 text-xs font-inter font-medium hover:bg-[#D5F5D1] cursor-pointer"
			>
				<span>Kelola di Daftar Owner</span>
				<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" /></svg>
			</button>
		{/if}
	</div>

	<div class="overflow-x-auto">
		<table class="w-full text-left border-collapse min-w-[820px]">
			<thead>
				<tr class="border-b border-[#E5E7EB] bg-[#FAFAFA] text-[11px] uppercase tracking-wider font-inter text-[#6B7280]">
					<th class="py-3 px-4 font-medium">Tenant</th>
					<th class="py-3 px-3 font-medium">Paket</th>
					<th class="py-3 px-3 font-medium text-right">Requests</th>
					<th class="py-3 px-3 font-medium text-right">Total Token</th>
					<th class="py-3 px-3 font-medium text-right">Modal Provider</th>
					<th class="py-3 px-3 font-medium text-right">Tertagih</th>
					<th class="py-3 px-4 font-medium text-right">Sisa Saldo AI</th>
				</tr>
			</thead>
			<tbody class="divide-y divide-[#F3F4F6] text-xs font-inter">
				{#if loading && topOwners.length === 0}
					<tr class="animate-pulse">
						<td colspan="7" class="py-5 px-4"><div class="h-4 w-full bg-[#F3F4F6] rounded"></div></td>
					</tr>
				{:else if topOwners.length === 0}
					<tr>
						<td colspan="7" class="py-10 px-4 text-center text-sm text-[#6B7280]">
							Belum ada tenant dengan pemakaian token pada periode ini.
						</td>
					</tr>
				{:else}
					{#each topOwners as row (row.ownerId)}
						{@const planBadge = getPlanBadgeMeta(row.planTier)}
						<tr class="hover:bg-[#FAFAFA] transition-colors">
							<td class="py-3 px-4 align-top">
								<div class="font-medium text-[#111111]">{row.businessName}</div>
								<div class="text-[11px] text-[#6B7280]">{row.email}</div>
							</td>

							<td class="py-3 px-3 align-top">
								<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border {planBadge.classes}">
									{planBadge.label}
								</span>
								{#if row.status === 'suspended'}
									<div class="text-[10px] text-red-600 font-medium mt-0.5">Ditangguhkan</div>
								{/if}
							</td>

							<td class="py-3 px-3 align-top text-right">
								<div class="font-medium text-[#111111]">{row.requestsCount.toLocaleString('id-ID')}</div>
								<div class="text-[10px] text-[#6B7280]">
									Avg {row.avgLatencyMs} ms
									{#if row.errorCount > 0}
										· <span class="text-red-600">{row.errorCount} err</span>
									{/if}
								</div>
							</td>

							<td class="py-3 px-3 align-top text-right">
								<div class="font-medium text-[#111111]">{formatCompactNumber(row.totalTokens)}</div>
								<div class="text-[10px] text-[#6B7280]">
									{formatCompactNumber(row.inputTokens)} / {formatCompactNumber(row.outputTokens)}
								</div>
							</td>

							<td class="py-3 px-3 align-top text-right">
								<div class="font-medium text-[#111111]">{formatUsd(row.providerCostUsd, 4)}</div>
								<div class="text-[10px] text-[#6B7280]">
									≈ {formatIdr(row.providerCostUsd * fxRateIdr)}
								</div>
							</td>

							<td class="py-3 px-3 align-top text-right">
								<div class="font-medium text-[#0E6B2B]">{formatUsd(row.billedCostUsd, 4)}</div>
								<div class="text-[10px] text-[#6B7280]">
									Margin {formatUsd(row.marginUsd, 4)}
								</div>
							</td>

							<td class="py-3 px-4 align-top text-right">
								<div class="font-medium {row.totalCreditUsd < 0.2 && row.planTier === 'pro_saldo' ? 'text-amber-700' : 'text-[#111111]'}">
									{formatUsd(row.totalCreditUsd, 4)}
								</div>
								<div class="text-[10px] text-[#6B7280]">
									≈ {formatIdr(row.totalCreditUsd * fxRateIdr)}
								</div>
							</td>
						</tr>
					{/each}
				{/if}
			</tbody>
		</table>
	</div>
</section>
