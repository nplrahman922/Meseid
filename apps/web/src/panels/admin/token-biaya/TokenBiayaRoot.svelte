<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import TokenSummaryHeader from './components/TokenSummaryHeader.svelte';
	import ProviderCreditsBalanceCard from './components/ProviderCreditsBalanceCard.svelte';
	import TokenCostStatsGrid from './components/TokenCostStatsGrid.svelte';
	import DailyCostTrendChart from './components/DailyCostTrendChart.svelte';
	import ModelUsageBreakdownTable from './components/ModelUsageBreakdownTable.svelte';
	import TopTenantsUsageTable from './components/TopTenantsUsageTable.svelte';
	import { fetchAdminProviderCredits, fetchAdminTokenAnalytics } from './token-biaya-api.service';
	import { subscribeDomains } from '../../../lib/realtime/refresh-store';
	import type {
		AdminProviderCreditsResponse,
		AdminTokenAnalyticsPayload,
		AdminTokenAnalyticsPeriodKey,
		AdminTokenBillingFilter,
		AdminTokenFeatureFilter
	} from './token-biaya.types';

	interface Props {
		refreshSignal?: number;
		onNavigateTab?: (tabId: string) => void;
	}

	let { refreshSignal = 0, onNavigateTab }: Props = $props();

	let period = $state<AdminTokenAnalyticsPeriodKey>('30d');
	let customFrom = $state('');
	let customTo = $state('');
	let feature = $state<AdminTokenFeatureFilter>('all');
	let billingMode = $state<AdminTokenBillingFilter>('all');

	let data = $state<AdminTokenAnalyticsPayload | null>(null);
	let loading = $state(true);
	let errorMessage = $state<string | null>(null);
	let creditsData = $state<AdminProviderCreditsResponse | null>(null);
	let creditsLoading = $state(true);
	let creditsError = $state<string | null>(null);
	let lastHandledSignal = untrack(() => refreshSignal);

	async function loadProviderCredits(options?: { silent?: boolean }) {
		if (!options?.silent) creditsLoading = true;
		creditsError = null;
		try {
			creditsData = await fetchAdminProviderCredits();
		} catch (err: any) {
			if (!options?.silent) creditsError = err?.message || 'Gagal memeriksa saldo kredit provider AI.';
		} finally {
			if (!options?.silent) creditsLoading = false;
		}
	}

	async function loadAnalytics(options?: { silent?: boolean }) {
		if (!options?.silent) loading = true;
		errorMessage = null;
		try {
			const res = await fetchAdminTokenAnalytics({
				period,
				from: period === 'custom' ? customFrom : undefined,
				to: period === 'custom' ? customTo : undefined,
				feature,
				billingMode
			});
			data = res;
			customFrom = res.period.fromDate;
			customTo = res.period.toDate;
		} catch (err: any) {
			if (!options?.silent) errorMessage = err?.message || 'Gagal memuat analitik token & biaya.';
		} finally {
			if (!options?.silent) loading = false;
		}
	}

	function handleSelectPeriod(nextPeriod: AdminTokenAnalyticsPeriodKey) {
		period = nextPeriod;
		if (nextPeriod !== 'custom') {
			loadAnalytics();
		}
	}

	function handleApplyCustomRange(from: string, to: string) {
		period = 'custom';
		customFrom = from;
		customTo = to;
		loadAnalytics();
	}

	function handleChangeFeature(nextFeature: AdminTokenFeatureFilter) {
		feature = nextFeature;
		loadAnalytics();
	}

	function handleChangeBillingMode(nextMode: AdminTokenBillingFilter) {
		billingMode = nextMode;
		loadAnalytics();
	}

	onMount(() => {
		loadAnalytics();
		loadProviderCredits();
		return subscribeDomains(['admin-tokens'], () => {
			loadAnalytics({ silent: true });
			loadProviderCredits({ silent: true });
		});
	});

	$effect(() => {
		const sig = refreshSignal;
		if (sig > 0 && sig !== lastHandledSignal) {
			lastHandledSignal = sig;
			untrack(() => {
				loadAnalytics();
				loadProviderCredits();
			});
		}
	});
</script>

<div class="w-full max-w-6xl mx-auto space-y-6 pb-10">
	<TokenSummaryHeader
		{period}
		periodLabel={data?.period.label}
		fromDate={customFrom || data?.period.fromDate || ''}
		toDate={customTo || data?.period.toDate || ''}
		{feature}
		{billingMode}
		fx={data?.fx ?? null}
		generatedAt={data?.generatedAt ?? null}
		{loading}
		onSelectPeriod={handleSelectPeriod}
		onApplyCustomRange={handleApplyCustomRange}
		onChangeFeature={handleChangeFeature}
		onChangeBillingMode={handleChangeBillingMode}
		onRefresh={() => loadAnalytics()}
	/>

	{#if errorMessage}
		<div class="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs sm:text-sm font-inter text-red-700 flex items-center justify-between gap-3">
			<span>{errorMessage}</span>
			<button
				type="button"
				onclick={() => loadAnalytics()}
				class="px-3 py-1 rounded-lg bg-white border border-red-200 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer shrink-0"
			>
				Coba Lagi
			</button>
		</div>
	{/if}

	<ProviderCreditsBalanceCard
		data={creditsData}
		loading={creditsLoading}
		error={creditsError}
		onRefresh={() => loadProviderCredits()}
		onOpenProvidersTab={() => onNavigateTab?.('provider-model-ai')}
	/>

	<TokenCostStatsGrid
		summary={data?.summary ?? null}
		reconciliation={data?.reconciliation ?? null}
		fxRateIdr={data?.fx.rateIdr ?? 16500}
		{loading}
	/>

	<DailyCostTrendChart
		trend={data?.dailyTrend ?? []}
		fxRateIdr={data?.fx.rateIdr ?? 16500}
		{loading}
	/>

	<ModelUsageBreakdownTable
		models={data?.models ?? []}
		byFeature={data?.byFeature ?? []}
		fxRateIdr={data?.fx.rateIdr ?? 16500}
		{loading}
	/>

	<TopTenantsUsageTable
		topOwners={data?.topOwners ?? []}
		fxRateIdr={data?.fx.rateIdr ?? 16500}
		{loading}
		onOpenDaftarOwner={() => onNavigateTab?.('daftar-owner')}
	/>
</div>
