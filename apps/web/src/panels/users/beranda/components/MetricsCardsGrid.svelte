<script lang="ts">
	import type { BerandaBillingSnapshot, BerandaMetrics } from '../beranda.types';

	interface Props {
		metrics: BerandaMetrics | null;
		billing?: BerandaBillingSnapshot | null;
		unresolvedKbCount?: number;
		loading?: boolean;
		onOpenFinance?: () => void;
		onOpenKanal?: () => void;
		onOpenBilling?: () => void;
	}

	let {
		metrics,
		billing = null,
		unresolvedKbCount = 0,
		loading = false,
		onOpenFinance,
		onOpenKanal,
		onOpenBilling
	}: Props = $props();

	function formatRupiah(val: number): string {
		const abs = Math.abs(Math.round(val));
		const prefix = val < 0 ? '-Rp ' : 'Rp ';
		return `${prefix}${abs.toLocaleString('id-ID')}`;
	}

	function formatUsd(val: number): string {
		const num = Number(val || 0);
		return num < 1 && num > 0 ? `$${num.toFixed(4)}` : `$${num.toFixed(2)}`;
	}

	const fxRate = $derived(billing?.fx?.appliedRateIdr || 0);
	const isProActive = $derived(Boolean(billing?.wallet?.isPro && !billing?.wallet?.isProExpired));
	const isProUnlimited = $derived(Boolean(isProActive && billing?.wallet?.proIsUnlimited));
	const proCreditUsd = $derived(Number(billing?.wallet?.totalProCreditUsd ?? 0));
	const proCreditIdr = $derived(fxRate > 0 ? Math.round(proCreditUsd * fxRate) : 0);
	const dailySpentUsd = $derived(Number(billing?.wallet?.dailySpentUsd ?? 0));
	const freeDailyRemain = $derived(Number(billing?.wallet?.freeDailyRemainingUsd ?? 0));
	const freeWeeklyRemain = $derived(Number(billing?.wallet?.freeWeeklyRemainingUsd ?? 0));
</script>

<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
	<!-- Card 1: Transaksi bulan ini -->
	<button
		type="button"
		onclick={onOpenFinance}
		class="text-left bg-[#FAF9F6] rounded-2xl border border-[#E5E5DF] p-5 flex flex-col justify-between space-y-4 hover:border-[#1D5E37]/40 transition-colors cursor-pointer"
	>
		<div class="flex items-center justify-between w-full gap-2">
			<span class="text-xs font-inter text-[#6B726D] truncate">Transaksi bulan ini</span>
			<span class="text-[#1D5E37] text-[11px] font-inter font-medium bg-[#EAEFE9] px-2 py-0.5 rounded-full whitespace-nowrap shrink-0">Jurnal</span>
		</div>
		{#if loading && !metrics}
			<div class="h-12 rounded-lg bg-[#F3F3EE] animate-pulse"></div>
		{:else}
			<div class="space-y-1">
				<div class="text-xl sm:text-2xl font-inter font-normal text-[#1F2421] tabular-nums">
					{(metrics?.transactionsCount ?? 0).toLocaleString('id-ID')} transaksi
				</div>
				<div class="text-xs font-inter text-[#1D5E37]">
					{(metrics?.transactionsVerified ?? 0).toLocaleString('id-ID')} disertai bukti
				</div>
			</div>
		{/if}
		<div class="text-[11px] font-inter text-[#8A918C] pt-2 border-t border-[#ECECE6] w-full">
			{metrics?.monthLabel || 'Bulan berjalan'}
		</div>
	</button>

	<!-- Card 2: Saldo kas & bank -->
	<button
		type="button"
		onclick={onOpenFinance}
		class="text-left bg-[#FAF9F6] rounded-2xl border border-[#E5E5DF] p-5 flex flex-col justify-between space-y-4 hover:border-[#1D5E37]/40 transition-colors cursor-pointer"
	>
		<div class="flex items-center justify-between w-full gap-2">
			<span class="text-xs font-inter text-[#6B726D] truncate">Saldo kas &amp; bank</span>
			<svg class="w-4 h-4 text-[#1D5E37] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<line x1="7" y1="17" x2="17" y2="7" />
				<polyline points="7 7 17 7 17 17" />
			</svg>
		</div>
		{#if loading && !metrics}
			<div class="h-12 rounded-lg bg-[#F3F3EE] animate-pulse"></div>
		{:else}
			<div class="space-y-1">
				<div class="text-xl sm:text-2xl font-inter font-normal text-[#1F2421] tabular-nums">
					{formatRupiah(metrics?.cashBalance ?? 0)}
				</div>
				<div class="text-xs font-inter {(metrics?.monthNetCashFlow ?? 0) >= 0 ? 'text-[#1D5E37]' : 'text-[#DC2626]'}">
					Arus bln ini {(metrics?.monthNetCashFlow ?? 0) >= 0 ? '+' : ''}{formatRupiah(metrics?.monthNetCashFlow ?? 0)}
				</div>
			</div>
		{/if}
		<div class="text-[11px] font-inter text-[#8A918C] pt-2 border-t border-[#ECECE6] w-full">
			Gabungan akun kas aktif
		</div>
	</button>

	<!-- Card 3: Pesan hari ini -->
	<button
		type="button"
		onclick={onOpenKanal}
		class="text-left bg-[#FAF9F6] rounded-2xl border border-[#E5E5DF] p-5 flex flex-col justify-between space-y-4 hover:border-[#1D5E37]/40 transition-colors cursor-pointer"
	>
		<div class="flex items-center justify-between w-full gap-2">
			<span class="text-xs font-inter text-[#6B726D] truncate">Pesan hari ini</span>
			{#if unresolvedKbCount > 0}
				<span
					title="{unresolvedKbCount} pertanyaan perlu ditambahkan ke Knowledge Base"
					class="inline-flex items-center gap-1 text-[11px] font-inter font-medium text-amber-800 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200 whitespace-nowrap shrink-0"
				>
					<span class="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
					<span>{unresolvedKbCount} KB</span>
				</span>
			{:else}
				<svg class="w-4 h-4 text-[#1D5E37] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<line x1="7" y1="17" x2="17" y2="7" />
					<polyline points="7 7 17 7 17 17" />
				</svg>
			{/if}
		</div>
		{#if loading && !metrics}
			<div class="h-12 rounded-lg bg-[#F3F3EE] animate-pulse"></div>
		{:else}
			<div class="space-y-1">
				<div class="text-xl sm:text-2xl font-inter font-normal text-[#1F2421] tabular-nums">
					{(metrics?.messagesTodayCount ?? 0).toLocaleString('id-ID')} pesan
				</div>
				<div class="text-xs font-inter text-[#1D5E37]">
					WA: {metrics?.whatsappTodayCount ?? 0} · Telegram: {metrics?.telegramTodayCount ?? 0}
				</div>
			</div>
		{/if}
		<div class="text-[11px] font-inter text-[#8A918C] pt-2 border-t border-[#ECECE6] w-full">
			Hari ini ({metrics?.timezone || 'Asia/Jakarta'})
		</div>
	</button>

	<!-- Card 4: Kredit AI & Paket -->
	<button
		type="button"
		onclick={onOpenBilling}
		class="text-left bg-[#FAF9F6] rounded-2xl border border-[#E5E5DF] p-5 flex flex-col justify-between space-y-4 hover:border-[#1D5E37]/40 transition-colors cursor-pointer"
	>
		<div class="flex items-center justify-between w-full gap-2">
			<span class="text-xs font-inter text-[#6B726D] truncate">Kredit AI &amp; paket</span>
			<span class="text-[11px] font-inter font-medium px-2 py-0.5 rounded-full whitespace-nowrap shrink-0 {isProActive ? 'bg-[#EAEFE9] text-[#1D5E37]' : 'bg-[#F3F3EE] text-[#4B5563]'}">
				{isProUnlimited ? 'Pro' : isProActive ? 'Pro' : 'Gratis'}
			</span>
		</div>
		{#if loading && !billing}
			<div class="h-12 rounded-lg bg-[#F3F3EE] animate-pulse"></div>
		{:else if isProUnlimited}
			<div class="space-y-1">
				<div class="text-xl sm:text-2xl font-inter font-normal text-[#1F2421] tabular-nums">Unlimited</div>
				<div class="text-xs font-inter text-[#1D5E37]">Pemakaian hari ini {formatUsd(dailySpentUsd)}</div>
			</div>
			<div class="text-[11px] font-inter text-[#8A918C] pt-2 border-t border-[#ECECE6] w-full">
				Akses penuh model Pro
			</div>
		{:else if isProActive}
			<div class="space-y-1">
				<div class="text-xl sm:text-2xl font-inter font-normal text-[#1F2421] tabular-nums">
					{formatUsd(proCreditUsd)}
				</div>
				<div class="text-xs font-inter text-[#1D5E37]">
					{#if proCreditIdr > 0}≈ {formatRupiah(proCreditIdr)} · {/if}Hari ini {formatUsd(dailySpentUsd)}
				</div>
			</div>
			<div class="text-[11px] font-inter text-[#8A918C] pt-2 border-t border-[#ECECE6] w-full">
				{#if fxRate > 0}1 USD ≈ Rp {fxRate.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}{:else}Paket Pro aktif{/if}
			</div>
		{:else}
			<div class="space-y-1">
				<div class="text-xl sm:text-2xl font-inter font-normal text-[#1F2421] tabular-nums">
					{formatUsd(freeDailyRemain)} / hari
				</div>
				<div class="text-xs font-inter text-[#4B5563]">
					Sisa mingguan: {formatUsd(freeWeeklyRemain)}
				</div>
			</div>
			<div class="text-[11px] font-inter text-[#8A918C] pt-2 border-t border-[#ECECE6] w-full">
				Model Free Tier aktif
			</div>
		{/if}
	</button>
</div>
