<script lang="ts">
	import type {
		AdminLedgerReconciliation,
		AdminTokenSummaryStats
	} from '../token-biaya.types';
	import { formatCompactNumber, formatIdr, formatUsd } from '../../ringkasan/ringkasan-api.service';

	interface Props {
		summary: AdminTokenSummaryStats | null;
		reconciliation: AdminLedgerReconciliation | null;
		fxRateIdr: number;
		loading?: boolean;
	}

	let { summary, reconciliation, fxRateIdr, loading = false }: Props = $props();

	let marginPct = $derived(
		summary && summary.billedCostUsd > 0
			? ((summary.marginUsd / summary.billedCostUsd) * 100).toFixed(1)
			: '0.0'
	);
</script>

<section aria-label="KPI utama token dan biaya AI" class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
	{#if loading && !summary}
		{#each Array(4) as _}
			<div class="rounded-2xl bg-white border border-[#E4E6E2] p-5 h-36 animate-pulse">
				<div class="h-3 w-28 bg-[#F4F5F3] rounded"></div>
				<div class="h-7 w-36 bg-[#F4F5F3] rounded mt-4"></div>
				<div class="h-3 w-44 bg-[#F4F5F3] rounded mt-4"></div>
			</div>
		{/each}
	{:else if summary && reconciliation}
		<!-- Card 1: Total Token & Requests -->
		<article class="rounded-2xl bg-white border border-[#E4E6E2] p-5 shadow-2xs space-y-2.5">
			<div class="flex items-center justify-between gap-2">
				<span class="text-xs font-inter text-[#6B726D]">Total Token (Periode)</span>
				<span class="px-2 py-0.5 rounded-full bg-[#E9EFEA] text-[#1B4332] text-[10px] font-medium shrink-0">
					{summary.requestsCount.toLocaleString('id-ID')} req
				</span>
			</div>
			<div class="text-2xl font-inter font-semibold text-[#1F2421] tabular-nums">
				{formatCompactNumber(summary.totalTokens)}
				<span class="text-xs font-inter font-normal text-[#6B726D]">token</span>
			</div>
			<div class="text-[11px] font-inter text-[#4B5563] space-y-0.5">
				<div>
					In <strong class="text-[#1F2421]">{formatCompactNumber(summary.inputTokens)}</strong> · Out
					<strong class="text-[#1F2421]">{formatCompactNumber(summary.outputTokens)}</strong>
					{#if (summary.avgInputTokensPerReq ?? 0) > 0}
						<span class="text-[#6B726D]" title="Termasuk System Prompt, Knowledge Base, riwayat chat, dan definisi tool MCP">
							(~{formatCompactNumber(summary.avgInputTokensPerReq ?? 0)} in/req)
						</span>
					{/if}
				</div>
				{#if (summary.freeTokens ?? 0) > 0 || (summary.paidTokens ?? 0) > 0}
					<div class="text-[#1B4332]">
						Gratis ($0): <strong>{formatCompactNumber(summary.freeTokens ?? 0)}</strong> · Berbayar:
						<strong class="text-[#1F2421]">{formatCompactNumber(summary.paidTokens ?? 0)}</strong>
					</div>
				{:else}
					<div class="text-[#6B726D]">
						Chat {summary.chatRequestsCount} · Guardrail {summary.guardrailRequestsCount} · Lainnya {summary.otherRequestsCount}
					</div>
				{/if}
			</div>
		</article>

		<!-- Card 2: Modal Provider vs Tertagih -->
		<article class="rounded-2xl bg-white border border-[#E4E6E2] p-5 shadow-2xs space-y-2.5">
			<div class="flex items-center justify-between gap-2">
				<span class="text-xs font-inter text-[#6B726D]">Biaya Modal vs Tertagih</span>
				<span class="text-[10px] font-inter font-medium text-[#1B4332] shrink-0">USD & IDR</span>
			</div>
			<div class="text-2xl font-inter font-semibold text-[#1F2421] tabular-nums">
				{formatUsd(summary.providerCostUsd, 4)}
			</div>
			<div class="text-[11px] font-inter space-y-0.5">
				<div class="text-[#4B5563]">
					Modal ≈ <strong class="text-[#1F2421]">{formatIdr(summary.providerCostUsd * fxRateIdr)}</strong>
				</div>
				<div class="text-[#1B4332]">
					Tertagih: <strong>{formatUsd(summary.billedCostUsd, 4)}</strong> ({formatIdr(summary.billedCostUsd * fxRateIdr)})
				</div>
			</div>
		</article>

		<!-- Card 3: Margin & Rekonsiliasi Subsidi -->
		<article class="rounded-2xl bg-white border border-[#E4E6E2] p-5 shadow-2xs space-y-2.5">
			<div class="flex items-center justify-between gap-2">
				<span class="text-xs font-inter text-[#6B726D]">Margin & Kredit</span>
				<span
					class="px-2 py-0.5 rounded-full text-[10px] font-medium shrink-0 {summary.marginUsd >= 0
						? 'bg-[#E9EFEA] text-[#1B4332]'
						: 'bg-red-50 text-red-700'}"
				>
					{summary.marginUsd >= 0 ? '+' : ''}{marginPct}%
				</span>
			</div>
			<div class="text-2xl font-inter font-semibold {summary.marginUsd >= 0 ? 'text-[#1B4332]' : 'text-red-600'}">
				{formatUsd(summary.marginUsd, 4)}
			</div>
			<div class="text-[11px] font-inter space-y-0.5">
				<div class="text-[#4B5563]">
					Potong Wallet Pro: <strong class="text-[#1F2421]">{formatUsd(reconciliation.proDeductedUsd, 4)}</strong>
				</div>
				<div class="text-[#6B726D]">
					Subsidi Free/Unl: <strong class="{reconciliation.totalSubsidyUsd > 0 ? 'text-amber-700' : 'text-[#1F2421]'}">{formatUsd(reconciliation.totalSubsidyUsd, 4)}</strong>
					{#if reconciliation.adminGrantUsd > 0}
						· Grant {formatUsd(reconciliation.adminGrantUsd, 2)}
					{/if}
				</div>
			</div>
		</article>

		<!-- Card 4: Latensi & Error Rate -->
		<article class="rounded-2xl bg-white border border-[#E4E6E2] p-5 shadow-2xs space-y-2.5">
			<div class="flex items-center justify-between gap-2">
				<span class="text-xs font-inter text-[#6B726D]">Latensi & Error Rate</span>
				<span
					class="px-2 py-0.5 rounded-full text-[10px] font-medium shrink-0 {summary.errorRatePct > 5
						? 'bg-red-50 text-red-700'
						: summary.errorRatePct > 0
							? 'bg-amber-50 text-amber-700'
							: 'bg-[#E9EFEA] text-[#1B4332]'}"
				>
					Error {summary.errorRatePct}%
				</span>
			</div>
			<div class="text-2xl font-inter font-semibold text-[#1F2421] tabular-nums">
				{summary.avgLatencyMs.toLocaleString('id-ID')} <span class="text-sm font-normal text-[#6B726D]">ms</span>
			</div>
			<div class="text-[11px] font-inter space-y-0.5">
				<div class="text-[#4B5563]">
					P95 Latensi: <strong class="text-[#1F2421]">{summary.p95LatencyMs.toLocaleString('id-ID')} ms</strong>
				</div>
				<div class="text-[#6B726D]">
					OK {summary.okCount} · Error {summary.errorCount} · Timeout {summary.timeoutCount}
				</div>
			</div>
		</article>
	{/if}
</section>
