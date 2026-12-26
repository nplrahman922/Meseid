<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { subscribeDomains } from '../../../lib/realtime/refresh-store';
	import AlertsManagementCard from './components/AlertsManagementCard.svelte';
	import SystemHealthTableCard from './components/SystemHealthTableCard.svelte';
	import BotSessionsHealthCard from './components/BotSessionsHealthCard.svelte';
	import ModerationLexiconsCard from './components/ModerationLexiconsCard.svelte';
	import {
		createAdminAlert,
		deleteModerationLexicon,
		fetchAdminAlerts,
		fetchAdminChannelsHealth,
		fetchAdminSystemLogs,
		fetchModerationLexicons,
		purgeOldSystemLogs,
		resetStaleChannel,
		toggleModerationLexicon,
		updateAdminAlertStatus,
		upsertModerationLexicon
	} from './log-error-api.service';
	import type {
		AdminAlertSeverity,
		AdminAlertsResponse,
		AdminAlertStatus,
		AdminChannelHealthRow,
		AdminChannelsHealthResponse,
		AdminSystemLogsResponse,
		ModerationCategory,
		ModerationLexiconsResponse
	} from './log-error.types';

	interface Props {
		refreshSignal?: number;
	}

	let { refreshSignal = 0 }: Props = $props();

	let alertsData = $state<AdminAlertsResponse | null>(null);
	let logsData = $state<AdminSystemLogsResponse | null>(null);
	let channelsData = $state<AdminChannelsHealthResponse | null>(null);
	let lexiconsData = $state<ModerationLexiconsResponse | null>(null);

	let loadingAlerts = $state(false);
	let loadingLogs = $state(false);
	let loadingChannels = $state(false);
	let loadingLexicons = $state(false);

	let alertStatusFilter = $state('all');
	let alertSeverityFilter = $state('all');
	let logLevelFilter = $state('all');
	let logComponentFilter = $state('all');
	let logSearch = $state('');
	let lexiconCategoryFilter = $state('all');

	let toastMessage = $state<string | null>(null);
	let errorMessage = $state<string | null>(null);

	function showToast(msg: string) {
		errorMessage = null;
		toastMessage = msg;
		setTimeout(() => {
			if (toastMessage === msg) toastMessage = null;
		}, 4500);
	}

	function showError(err: unknown) {
		errorMessage = err instanceof Error ? err.message : 'Terjadi kesalahan operasional.';
	}

	async function loadAlerts() {
		loadingAlerts = true;
		try {
			alertsData = await fetchAdminAlerts({
				status: alertStatusFilter,
				severity: alertSeverityFilter,
				limit: 60
			});
		} catch (e) {
			showError(e);
		} finally {
			loadingAlerts = false;
		}
	}

	async function loadLogs() {
		loadingLogs = true;
		try {
			logsData = await fetchAdminSystemLogs({
				level: logLevelFilter,
				component: logComponentFilter,
				search: logSearch,
				limit: 80
			});
		} catch (e) {
			showError(e);
		} finally {
			loadingLogs = false;
		}
	}

	async function loadChannels() {
		loadingChannels = true;
		try {
			channelsData = await fetchAdminChannelsHealth();
		} catch (e) {
			showError(e);
		} finally {
			loadingChannels = false;
		}
	}

	async function loadLexicons() {
		loadingLexicons = true;
		try {
			lexiconsData = await fetchModerationLexicons({
				category: lexiconCategoryFilter
			});
		} catch (e) {
			showError(e);
		} finally {
			loadingLexicons = false;
		}
	}

	async function loadAll(options?: { silent?: boolean }) {
		if (options?.silent) {
			await Promise.all([
				fetchAdminAlerts({ status: alertStatusFilter, severity: alertSeverityFilter, limit: 60 }).then((r) => (alertsData = r)).catch(() => {}),
				fetchAdminSystemLogs({ level: logLevelFilter, component: logComponentFilter, search: logSearch, limit: 80 }).then((r) => (logsData = r)).catch(() => {}),
				fetchAdminChannelsHealth().then((r) => (channelsData = r)).catch(() => {}),
				fetchModerationLexicons({ category: lexiconCategoryFilter }).then((r) => (lexiconsData = r)).catch(() => {})
			]);
			return;
		}
		await Promise.all([loadAlerts(), loadLogs(), loadChannels(), loadLexicons()]);
	}

	onMount(() => {
		loadAll();
		return subscribeDomains(['admin-ops'], () => loadAll({ silent: true }));
	});

	let lastRefresh = untrack(() => refreshSignal);
	$effect(() => {
		const sig = refreshSignal;
		if (sig > 0 && sig !== lastRefresh) {
			lastRefresh = sig;
			untrack(() => {
				loadAll();
			});
		}
	});

	let activeLexiconCount = $derived(
		(lexiconsData?.lexicons || []).filter((l) => l.is_active).length
	);
	let channelIssueCount = $derived(
		(channelsData?.summary.errorCount ?? 0) + (channelsData?.summary.disconnectedCount ?? 0)
	);

	async function handleCreateAlert(payload: {
		severity: AdminAlertSeverity;
		title: string;
		description: string;
	}) {
		try {
			const msg = await createAdminAlert(payload);
			showToast(msg);
			await loadAlerts();
		} catch (e) {
			showError(e);
		}
	}

	async function handleUpdateAlertStatus(id: string, nextStatus: AdminAlertStatus) {
		try {
			const msg = await updateAdminAlertStatus(id, nextStatus);
			showToast(msg);
			await loadAlerts();
		} catch (e) {
			showError(e);
		}
	}

	async function handlePurgeLogs(days: number) {
		try {
			const msg = await purgeOldSystemLogs(days);
			showToast(msg);
			await loadLogs();
		} catch (e) {
			showError(e);
		}
	}

	async function handleResetChannel(row: AdminChannelHealthRow) {
		try {
			const msg = await resetStaleChannel(row.ownerId, row.channelType, row.connectionId);
			showToast(msg);
			await loadChannels();
		} catch (e) {
			showError(e);
		}
	}

	async function handleAddLexicon(payload: {
		term: string;
		category: ModerationCategory;
		requires_ai_check: boolean;
		notes?: string;
	}) {
		try {
			const msg = await upsertModerationLexicon(payload);
			showToast(msg);
			await loadLexicons();
		} catch (e) {
			showError(e);
		}
	}

	async function handleToggleLexicon(id: string, nextActive: boolean) {
		try {
			const msg = await toggleModerationLexicon(id, nextActive);
			showToast(msg);
			await loadLexicons();
		} catch (e) {
			showError(e);
		}
	}

	async function handleDeleteLexicon(id: string) {
		try {
			const msg = await deleteModerationLexicon(id);
			showToast(msg);
			await loadLexicons();
		} catch (e) {
			showError(e);
		}
	}
</script>

<div class="w-full max-w-6xl mx-auto space-y-6 pb-10">
	<!-- Page Header -->
	<header class="w-full space-y-4">
		<div class="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
			<div class="space-y-1.5">
				<div class="flex flex-wrap items-center gap-2">
					<h1 class="text-2xl sm:text-3xl font-intel font-normal text-[#111111] tracking-wide">
						Log Error &amp; Alert Operasional
					</h1>
					<span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-inter font-medium rounded-full bg-[#E8F9E6] text-[#0E6B2B] border border-[#1ED10E]/30">
						<span class="w-1.5 h-1.5 rounded-full bg-[#1ED10E]"></span>
						<span>Zero-PII Metadata</span>
					</span>
				</div>
				<p class="text-sm font-inter text-[#4B5563]">
					Pemantauan insiden sistem real-time, kesehatan kanal bot tenant, dan kamus moderasi guardrail.
				</p>
			</div>

			<button
				type="button"
				disabled={loadingAlerts || loadingLogs || loadingChannels || loadingLexicons}
				onclick={() => loadAll()}
				title="Muat ulang data"
				aria-label="Muat ulang data"
				class="self-start lg:self-auto p-2 text-[#4B5563] bg-white border border-[#E5E7EB] rounded-xl hover:bg-[#F9FAFB] hover:text-[#111111] cursor-pointer disabled:opacity-50 shrink-0"
			>
				<svg class="w-4 h-4 {loadingAlerts || loadingLogs || loadingChannels || loadingLexicons ? 'animate-spin text-[#0E6B2B]' : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36" /><polyline points="21 3 21 9 15 9" /></svg>
			</button>
		</div>

		<div class="w-full flex items-center py-0.5">
			<div class="relative w-full flex items-center">
				<div class="w-2.5 h-2.5 rounded-full border-2 border-[#1ED10E] bg-white shrink-0"></div>
				<div class="flex-1 h-[1.5px] bg-[#1ED10E]/60"></div>
				<div class="w-2.5 h-2.5 rounded-full border-2 border-[#1ED10E] bg-white shrink-0"></div>
			</div>
		</div>
	</header>

	{#if toastMessage}
		<div class="px-4 py-3 rounded-xl border border-[#C6F0C2] bg-[#E8F9E6] text-[#0E6B2B] text-xs font-inter font-medium flex items-center justify-between gap-2">
			<span>{toastMessage}</span>
			<button type="button" onclick={() => (toastMessage = null)} title="Tutup" aria-label="Tutup notifikasi" class="p-1 rounded-lg hover:bg-black/5 cursor-pointer shrink-0">
				<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
			</button>
		</div>
	{/if}

	{#if errorMessage}
		<div class="px-4 py-3 rounded-xl border border-red-200 bg-red-50 text-red-700 text-xs font-inter font-medium flex items-center justify-between gap-2">
			<span>{errorMessage}</span>
			<button type="button" onclick={() => (errorMessage = null)} title="Tutup" aria-label="Tutup notifikasi error" class="p-1 rounded-lg hover:bg-black/5 cursor-pointer shrink-0">
				<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
			</button>
		</div>
	{/if}

	<!-- KPI Strip -->
	<div class="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 font-inter">
		<div class="bg-white rounded-2xl border border-[#E5E7EB] p-4 shadow-2xs">
			<p class="text-[11px] font-medium text-[#6B7280] uppercase tracking-wider">Alert Open</p>
			<p class="text-2xl font-intel font-semibold mt-1 {(alertsData?.summary.openAlerts ?? 0) > 0 ? 'text-red-600' : 'text-[#0E6B2B]'}">
				{alertsData?.summary.openAlerts ?? 0}
			</p>
			<p class="text-[11px] text-[#6B7280] mt-0.5">
				Critical: {alertsData?.summary.openCritical ?? 0} · High: {alertsData?.summary.openHigh ?? 0}
			</p>
		</div>

		<div class="bg-white rounded-2xl border border-[#E5E7EB] p-4 shadow-2xs">
			<p class="text-[11px] font-medium text-[#6B7280] uppercase tracking-wider">Error 24 Jam</p>
			<p class="text-2xl font-intel font-semibold mt-1 {(logsData?.summary.errors24h ?? 0) > 0 ? 'text-red-600' : 'text-[#111111]'}">
				{logsData?.summary.errors24h ?? 0}
			</p>
			<p class="text-[11px] text-[#6B7280] mt-0.5">
				Warning 24j: {logsData?.summary.warns24h ?? 0} · Total: {logsData?.summary.totalLogs ?? 0}
			</p>
		</div>

		<div class="bg-white rounded-2xl border border-[#E5E7EB] p-4 shadow-2xs">
			<p class="text-[11px] font-medium text-[#6B7280] uppercase tracking-wider">Kanal Bermasalah</p>
			<p class="text-2xl font-intel font-semibold mt-1 {channelIssueCount > 0 ? 'text-amber-600' : 'text-[#0E6B2B]'}">
				{channelIssueCount}
			</p>
			<p class="text-[11px] text-[#6B7280] mt-0.5">
				Sehat: {channelsData?.summary.healthyCount ?? 0} / {channelsData?.summary.totalConnections ?? 0} koneksi
			</p>
		</div>

		<div class="bg-white rounded-2xl border border-[#E5E7EB] p-4 shadow-2xs">
			<p class="text-[11px] font-medium text-[#6B7280] uppercase tracking-wider">Kamus Moderasi</p>
			<p class="text-2xl font-intel font-semibold text-[#111111] mt-1">
				{activeLexiconCount}
			</p>
			<p class="text-[11px] text-[#6B7280] mt-0.5">
				Total entri terdaftar: {lexiconsData?.total ?? 0}
			</p>
		</div>
	</div>

	<!-- Section 1: Operational Alerts -->
	<AlertsManagementCard
		data={alertsData}
		loading={loadingAlerts}
		statusFilter={alertStatusFilter}
		severityFilter={alertSeverityFilter}
		onFilterChange={(st, sev) => {
			alertStatusFilter = st;
			alertSeverityFilter = sev;
			loadAlerts();
		}}
		onCreateAlert={handleCreateAlert}
		onUpdateStatus={handleUpdateAlertStatus}
	/>

	<!-- Section 2: System Logs & 24h Health -->
	<SystemHealthTableCard
		data={logsData}
		loading={loadingLogs}
		levelFilter={logLevelFilter}
		componentFilter={logComponentFilter}
		searchQuery={logSearch}
		onFilterChange={(lvl, comp, q) => {
			logLevelFilter = lvl;
			logComponentFilter = comp;
			logSearch = q;
			loadLogs();
		}}
		onPurgeOldLogs={handlePurgeLogs}
	/>

	<!-- Section 3 & 4: Bot/Channel Health & Moderation Lexicons -->
	<BotSessionsHealthCard
		data={channelsData}
		loading={loadingChannels}
		onResetChannel={handleResetChannel}
	/>

	<ModerationLexiconsCard
		data={lexiconsData}
		loading={loadingLexicons}
		categoryFilter={lexiconCategoryFilter}
		onCategoryChange={(cat) => {
			lexiconCategoryFilter = cat;
			loadLexicons();
		}}
		onAddTerm={handleAddLexicon}
		onToggleTerm={handleToggleLexicon}
		onDeleteTerm={handleDeleteLexicon}
	/>
</div>
