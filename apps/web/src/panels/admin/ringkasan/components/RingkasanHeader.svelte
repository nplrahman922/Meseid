<script lang="ts">
	import type { AdminOverviewPeriodKey } from '../ringkasan.types';
	import { formatSyncTime } from '../ringkasan-api.service';

	interface Props {
		period: AdminOverviewPeriodKey;
		periodLabel?: string;
		generatedAt?: string | null;
		loading?: boolean;
		onSelectPeriod: (period: AdminOverviewPeriodKey) => void;
		onRefresh: () => void;
	}

	let {
		period,
		periodLabel = 'Hari Ini (WIB)',
		generatedAt = null,
		loading = false,
		onSelectPeriod,
		onRefresh
	}: Props = $props();

	const periodOptions: Array<{ key: AdminOverviewPeriodKey; label: string }> = [
		{ key: 'today', label: 'Hari Ini' },
		{ key: '7d', label: '7 Hari' },
		{ key: '30d', label: '30 Hari' },
		{ key: 'month', label: 'Bulan Ini' }
	];
</script>

<header class="w-full space-y-4">
	<div class="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
		<div class="space-y-1.5">
			<div class="flex flex-wrap items-center gap-2">
				<h1 class="text-2xl sm:text-3xl font-intel font-normal text-[#111111] tracking-wide">
					Ringkasan Operasional
				</h1>
				<span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#E8F9E6] text-[#0E6B2B] text-[11px] font-inter font-medium border border-[#1ED10E]/30">
					<span class="w-1.5 h-1.5 rounded-full bg-[#1ED10E]"></span>
					<span>Zero-Knowledge · Metadata Only</span>
				</span>
			</div>
			<p class="text-sm font-inter text-[#4B5563]">
				Pantauan menyeluruh kesehatan platform, tenant, kanal bot, biaya AI, dan pendapatan Midtrans.
			</p>
			<div class="flex flex-wrap items-center gap-2 pt-0.5 text-[11px] font-inter">
				<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-[#E5E7EB] text-[#374151]">
					<svg class="w-3.5 h-3.5 text-[#0E6B2B] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" ry="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></svg>
					<span class="text-[#6B7280]">Periode:</span>
					<strong class="font-medium text-[#111111]">{periodLabel}</strong>
				</span>
				<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-[#E5E7EB] text-[#6B7280]">
					<svg class="w-3.5 h-3.5 text-[#0E6B2B] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></svg>
					<span>Sinkronisasi:</span>
					<strong class="font-medium text-[#374151]">{formatSyncTime(generatedAt)}</strong>
				</span>
			</div>
		</div>

		<div class="flex flex-wrap items-center gap-2 shrink-0">
			<div
				role="group"
				aria-label="Filter periode ringkasan"
				class="inline-flex items-center p-1 rounded-xl bg-white border border-[#E5E7EB]"
			>
				{#each periodOptions as opt}
					<button
						type="button"
						disabled={loading}
						onclick={() => onSelectPeriod(opt.key)}
						class="px-3 py-1.5 text-xs font-intel rounded-lg transition-colors cursor-pointer disabled:opacity-60 {period ===
						opt.key
							? 'bg-[#0E6B2B] text-white font-medium shadow-2xs'
							: 'text-[#4B5563] hover:bg-[#F3F4F6]'}"
					>
						{opt.label}
					</button>
				{/each}
			</div>

			<button
				type="button"
				disabled={loading}
				onclick={onRefresh}
				title="Muat ulang data"
				aria-label="Muat ulang data"
				class="p-2 text-[#4B5563] bg-white border border-[#E5E7EB] rounded-xl hover:bg-[#F9FAFB] hover:text-[#111111] transition-colors cursor-pointer disabled:opacity-50"
			>
				<svg class="w-4 h-4 {loading ? 'animate-spin text-[#0E6B2B]' : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<path d="M21 12a9 9 0 1 1-2.64-6.36" />
					<polyline points="21 3 21 9 15 9" />
				</svg>
			</button>
		</div>
	</div>

	<div class="w-full flex items-center py-0.5">
		<div class="relative w-full flex items-center">
			<div class="w-2.5 h-2.5 rounded-full border-2 border-[#1ED10E] bg-white shrink-0"></div>
			<div class="flex-1 h-[1.5px] bg-[#1ED10E]/60"></div>
			<div class="w-2.5 h-2.5 rounded-full border-2 border-[#1ED10E] bg-white shrink-0"></div>
		</div>
	</div>
</header>
