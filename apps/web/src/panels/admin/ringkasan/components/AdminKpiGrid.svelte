<script lang="ts">
	import type { AdminOverviewPayload } from '../ringkasan.types';
	import { formatCompactNumber, formatIdr, formatUsd } from '../ringkasan-api.service';

	interface Props {
		data: AdminOverviewPayload | null;
		loading?: boolean;
		onNavigateTab?: (tabId: string) => void;
	}

	let { data, loading = false, onNavigateTab }: Props = $props();

	let totalChannels = $derived(
		(data?.channels.whatsappTotal ?? 0) + (data?.channels.telegramTotal ?? 0)
	);
	let connectedChannels = $derived(
		(data?.channels.whatsappConnected ?? 0) + (data?.channels.telegramConnected ?? 0)
	);
	let disconnectedChannels = $derived(
		(data?.channels.whatsappDisconnected ?? 0) + (data?.channels.telegramDisconnected ?? 0)
	);
	let providerIdr = $derived((data?.ai.providerCostUsd ?? 0) * (data?.ai.fxRateIdr ?? 16500));
	let billedIdr = $derived((data?.ai.billedCostUsd ?? 0) * (data?.ai.fxRateIdr ?? 16500));
	let marginIdr = $derived((data?.ai.marginUsd ?? 0) * (data?.ai.fxRateIdr ?? 16500));
</script>

<section aria-label="KPI Utama Operasional" class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
	<!-- KPI 1: Total Owner & Paket -->
	<button
		type="button"
		onclick={() => onNavigateTab?.('daftar-owner')}
		class="text-left bg-white rounded-2xl border border-[#E5E7EB] p-5 space-y-3 hover:border-[#1ED10E]/70 hover:shadow-xs transition-all cursor-pointer"
	>
		<div class="space-y-3">
		<div class="flex items-center justify-between gap-2">
			<span class="text-xs font-inter font-medium text-[#6B7280]">Total Owner &amp; Paket</span>
			<span class="px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#E8F9E6] text-[#0E6B2B] shrink-0">
				+{data?.stats.newOwnersInPeriod ?? 0} baru
			</span>
		</div>
		{#if loading && !data}
			<div class="h-8 w-24 rounded-lg bg-neutral-100 animate-pulse"></div>
		{:else}
			<div class="flex items-baseline gap-2">
				<span class="text-3xl font-intel font-semibold text-[#111111]">{data?.stats.owners ?? 0}</span>
				<span class="text-xs font-inter text-[#6B7280]">tenant ({data?.stats.users ?? 0} akun)</span>
			</div>
			<div class="text-xs font-inter text-[#4B5563] flex flex-wrap gap-x-3 gap-y-1">
				<span class="text-[#0E6B2B] font-medium">{data?.stats.activeOwners ?? 0} aktif</span>
				<span class={(data?.stats.suspendedOwners ?? 0) > 0 ? 'text-red-600 font-medium' : 'text-[#9CA3AF]'}>
					{data?.stats.suspendedOwners ?? 0} ditangguhkan
				</span>
			</div>
			<div class="pt-2 border-t border-[#F3F4F6] flex flex-wrap gap-1.5 text-[11px] font-inter">
				<span class="px-2 py-0.5 rounded-md bg-neutral-100/90 text-neutral-700">Gratis: <strong>{data?.stats.freeOwners ?? 0}</strong></span>
				<span class="px-2 py-0.5 rounded-md bg-emerald-50/90 text-emerald-800">Pro Saldo: <strong>{data?.stats.proSaldoOwners ?? 0}</strong></span>
				<span class="px-2 py-0.5 rounded-md bg-amber-50/90 text-amber-800">Pro Unlim: <strong>{data?.stats.proUnlimitedOwners ?? 0}</strong></span>
			</div>
		{/if}
		</div>
	</button>

	<!-- KPI 2: Kesehatan Kanal Bot -->
	<button
		type="button"
		onclick={() => onNavigateTab?.('daftar-owner')}
		class="text-left bg-white rounded-2xl border border-[#E5E7EB] p-5 space-y-3 hover:border-[#1ED10E]/70 hover:shadow-xs transition-all cursor-pointer"
	>
		<div class="space-y-3">
		<div class="flex items-center justify-between gap-2">
			<span class="text-xs font-inter font-medium text-[#6B7280]">Kesehatan Kanal Bot</span>
			<span class="px-2 py-0.5 rounded-full text-[11px] font-medium shrink-0 {disconnectedChannels === 0 ? 'bg-[#E8F9E6] text-[#0E6B2B]' : 'bg-amber-100 text-amber-800'}">
				{disconnectedChannels === 0 ? 'Semua Terhubung' : `${disconnectedChannels} putus`}
			</span>
		</div>
		{#if loading && !data}
			<div class="h-8 w-24 rounded-lg bg-neutral-100 animate-pulse"></div>
		{:else}
			<div class="flex items-baseline gap-2">
				<span class="text-3xl font-intel font-semibold text-[#111111]">{connectedChannels}</span>
				<span class="text-xs font-inter text-[#6B7280]">/ {totalChannels} kanal terhubung</span>
			</div>
			<div class="space-y-1 text-xs font-inter text-[#4B5563]">
				<div class="flex items-center justify-between">
					<span>WhatsApp</span>
					<span class="font-medium text-[#111111]">
						{data?.channels.whatsappConnected ?? 0} / {data?.channels.whatsappTotal ?? 0} aktif
					</span>
				</div>
				<div class="flex items-center justify-between">
					<span>Telegram</span>
					<span class="font-medium text-[#111111]">
						{data?.channels.telegramConnected ?? 0} / {data?.channels.telegramTotal ?? 0} aktif
					</span>
				</div>
			</div>
			<div class="pt-2 border-t border-[#F3F4F6] text-[11px] font-inter text-[#6B7280]">
				Onboarding selesai: <strong class="text-[#111111]">{data?.stats.onboardingCompletedOwners ?? 0}/{data?.stats.owners ?? 0}</strong> tenant
			</div>
		{/if}
		</div>
	</button>

	<!-- KPI 3: Beban & Margin AI -->
	<button
		type="button"
		onclick={() => onNavigateTab?.('token-biaya')}
		class="text-left bg-white rounded-2xl border border-[#E5E7EB] p-5 space-y-3 hover:border-[#1ED10E]/70 hover:shadow-xs transition-all cursor-pointer"
	>
		<div class="space-y-3">
		<div class="flex items-center justify-between gap-2">
			<span class="text-xs font-inter font-medium text-[#6B7280]">Beban &amp; Biaya AI</span>
			<span class="px-2 py-0.5 rounded-full text-[11px] font-medium bg-sky-50 text-sky-700 shrink-0">
				{formatCompactNumber(data?.ai.totalTokens ?? 0)} token
			</span>
		</div>
		{#if loading && !data}
			<div class="h-8 w-28 rounded-lg bg-neutral-100 animate-pulse"></div>
		{:else}
			<div class="flex items-baseline gap-2">
				<span class="text-3xl font-intel font-semibold text-[#111111]">{formatCompactNumber(data?.ai.requestsCount ?? 0)}</span>
				<span class="text-xs font-inter text-[#6B7280]">request ({data?.ai.avgLatencyMs ?? 0} ms)</span>
			</div>
			<div class="space-y-1 text-xs font-inter">
				<div class="flex items-center justify-between text-[#4B5563]">
					<span>Modal Provider</span>
					<span class="font-medium text-[#111111]">{formatUsd(data?.ai.providerCostUsd ?? 0)} ({formatIdr(providerIdr)})</span>
				</div>
				<div class="flex items-center justify-between text-[#4B5563]">
					<span>Kredit Tertagih</span>
					<span class="font-medium text-[#0E6B2B]">{formatUsd(data?.ai.billedCostUsd ?? 0)} ({formatIdr(billedIdr)})</span>
				</div>
			</div>
			<div class="pt-2 border-t border-[#F3F4F6] flex items-center justify-between text-[11px] font-inter">
				<span class="text-[#6B7280]">Estimasi Margin</span>
				<span class={(data?.ai.marginUsd ?? 0) >= 0 ? 'font-semibold text-[#0E6B2B]' : 'font-semibold text-red-600'}>
					{formatUsd(data?.ai.marginUsd ?? 0)} ({formatIdr(marginIdr)})
				</span>
			</div>
		{/if}
		</div>
	</button>

	<!-- KPI 4: Insiden & Alert -->
	<button
		type="button"
		onclick={() => onNavigateTab?.('log-error')}
		class="text-left bg-white rounded-2xl border border-[#E5E7EB] p-5 space-y-3 hover:border-[#1ED10E]/70 hover:shadow-xs transition-all cursor-pointer"
	>
		<div class="space-y-3">
		<div class="flex items-center justify-between gap-2">
			<span class="text-xs font-inter font-medium text-[#6B7280]">Insiden &amp; Alert</span>
			{#if (data?.health.criticalAlertsCount ?? 0) > 0}
				<span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-red-100 text-red-700">
					{data?.health.criticalAlertsCount} critical
				</span>
			{:else if (data?.health.openAlertsCount ?? 0) > 0}
				<span class="px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-100 text-amber-800">
					Perlu Dicek
				</span>
			{:else}
				<span class="px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#E8F9E6] text-[#0E6B2B]">
					Terkendali
				</span>
			{/if}
		</div>
		{#if loading && !data}
			<div class="h-8 w-24 rounded-lg bg-neutral-100 animate-pulse"></div>
		{:else}
			<div class="flex items-baseline gap-2">
				<span class="text-3xl font-intel font-semibold {(data?.health.openAlertsCount ?? 0) > 0 ? 'text-red-600' : 'text-[#111111]'}">
					{data?.health.openAlertsCount ?? 0}
				</span>
				<span class="text-xs font-inter text-[#6B7280]">alert open</span>
			</div>
			<div class="space-y-1 text-xs font-inter text-[#4B5563]">
				<div class="flex items-center justify-between">
					<span>Error/Fatal (24j)</span>
					<span class="font-medium {(data?.health.errors24hTotal ?? 0) > 0 ? 'text-red-600' : 'text-[#111111]'}">
						{data?.health.errors24hTotal ?? 0}
					</span>
				</div>
				<div class="flex items-center justify-between">
					<span>Warning (24j)</span>
					<span class="font-medium text-amber-700">{data?.health.warnings24hTotal ?? 0}</span>
				</div>
			</div>
			<div class="pt-2 border-t border-[#F3F4F6] text-[11px] font-inter text-[#0E6B2B] font-medium inline-flex items-center gap-1">
				<span>Buka Log Error &amp; Alert</span>
				<svg class="w-3 h-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" /></svg>
			</div>
		{/if}
		</div>
	</button>
</section>
