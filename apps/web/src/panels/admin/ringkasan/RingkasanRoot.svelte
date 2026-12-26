<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import RingkasanHeader from './components/RingkasanHeader.svelte';
	import AdminKpiGrid from './components/AdminKpiGrid.svelte';
	import SystemServicesCard from './components/SystemServicesCard.svelte';
	import AiTelemetryCard from './components/AiTelemetryCard.svelte';
	import RevenueAndHealthGrid from './components/RevenueAndHealthGrid.svelte';
	import { fetchAdminOverview } from './ringkasan-api.service';
	import { subscribeDomains } from '../../../lib/realtime/refresh-store';
	import type { AdminOverviewPayload, AdminOverviewPeriodKey } from './ringkasan.types';

	interface Props {
		refreshSignal?: number;
		onNavigateTab?: (tabId: string) => void;
	}

	let { refreshSignal = 0, onNavigateTab }: Props = $props();

	let period = $state<AdminOverviewPeriodKey>('today');
	let data = $state<AdminOverviewPayload | null>(null);
	let loading = $state(true);
	let errorMessage = $state<string | null>(null);
	let lastHandledSignal = untrack(() => refreshSignal);

	async function loadOverview(targetPeriod: AdminOverviewPeriodKey = period, options?: { silent?: boolean }) {
		if (!options?.silent) loading = true;
		errorMessage = null;
		try {
			data = await fetchAdminOverview(targetPeriod);
		} catch (err: any) {
			if (!options?.silent) errorMessage = err?.message || 'Gagal memuat ringkasan Admin.';
		} finally {
			if (!options?.silent) loading = false;
		}
	}

	function handleSelectPeriod(nextPeriod: AdminOverviewPeriodKey) {
		if (nextPeriod === period && data) return;
		period = nextPeriod;
		loadOverview(nextPeriod);
	}

	onMount(() => {
		loadOverview(period);
		return subscribeDomains(['admin-overview'], () => loadOverview(period, { silent: true }));
	});

	$effect(() => {
		const sig = refreshSignal;
		if (sig > 0 && sig !== lastHandledSignal) {
			lastHandledSignal = sig;
			untrack(() => {
				loadOverview(period);
			});
		}
	});
</script>

<div class="w-full max-w-6xl mx-auto space-y-6 pb-10">
	<RingkasanHeader
		{period}
		periodLabel={data?.period.label}
		generatedAt={data?.generatedAt ?? null}
		{loading}
		onSelectPeriod={handleSelectPeriod}
		onRefresh={() => loadOverview(period)}
	/>

	{#if errorMessage}
		<div class="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs sm:text-sm font-inter text-red-700 flex items-center justify-between gap-3">
			<span>{errorMessage}</span>
			<button
				type="button"
				onclick={() => loadOverview(period)}
				class="px-3 py-1 rounded-lg bg-white border border-red-200 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer shrink-0"
			>
				Coba Lagi
			</button>
		</div>
	{/if}

	<AdminKpiGrid {data} {loading} {onNavigateTab} />

	<SystemServicesCard services={data?.services ?? null} {loading} />

	<AiTelemetryCard
		ai={data?.ai ?? null}
		periodLabel={data?.period.label}
		{loading}
		onOpenTokenTab={() => onNavigateTab?.('token-biaya')}
	/>

	<RevenueAndHealthGrid
		revenue={data?.revenue ?? null}
		health={data?.health ?? null}
		periodLabel={data?.period.label}
		{loading}
		onOpenBillingTab={() => onNavigateTab?.('kuota-paket')}
		onOpenLogTab={() => onNavigateTab?.('log-error')}
	/>
</div>
