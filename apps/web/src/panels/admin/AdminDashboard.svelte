<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import AdminNavbar from '../../components/AdminNavbar.svelte';
	import AdminSidebar from '../../components/AdminSidebar.svelte';
	import MeseidBrandLogo from '../../components/MeseidBrandLogo.svelte';
	import EmptyState501 from '../../components/EmptyState501.svelte';
	import RingkasanRoot from './ringkasan/RingkasanRoot.svelte';
	import DaftarOwnerRoot from './daftar-owner/DaftarOwnerRoot.svelte';
	import TokenBiayaRoot from './token-biaya/TokenBiayaRoot.svelte';
	import ProviderModelAiRoot from './provider-model-ai/ProviderModelAiRoot.svelte';
	import KuotaPaketRoot from './kuota-paket/KuotaPaketRoot.svelte';
	import LogErrorRoot from './log-error/LogErrorRoot.svelte';
	import PenangguhanAkunRoot from './penangguhan-akun/PenangguhanAkunRoot.svelte';
	import { authState, checkAuth, logoutUser, requireAuth } from '../../auth/authStore';
	import { formatAdminDateTime } from '../../lib/dateTime';
	import { bumpAllAdminDomains } from '../../lib/realtime/refresh-store';
	import { startRealtimeSync } from '../../lib/realtime/sse-client';

	interface Props {
		adminName?: string;
		adminRoleTitle?: string;
		adminRoleSubtitle?: string;
		adminInitials?: string;
		onLogout?: () => void;
	}

	let {
		adminName: propAdminName,
		adminRoleTitle = 'System Admin',
		adminRoleSubtitle = 'Operasional · metadata saja',
		adminInitials: propAdminInitials,
		onLogout
	}: Props = $props();

	let isAuthorized = $state(false);
	let mainScrollEl = $state<HTMLElement | null>(null);
	let currentDateTime = $state(formatAdminDateTime());
	let clockInterval: ReturnType<typeof setInterval> | undefined;
	let stopRealtime: (() => void) | null = null;

	onMount(async () => {
		// 1. Guard route: redirect if not logged in as admin
		const ok = await requireAuth('admin');
		if (ok) {
			isAuthorized = true;
			stopRealtime = startRealtimeSync('admin');
		}

		// 2. Real-time live clock ticking every second
		clockInterval = setInterval(() => {
			currentDateTime = formatAdminDateTime();
		}, 1000);
	});

	onDestroy(() => {
		if (clockInterval) {
			clearInterval(clockInterval);
		}
		stopRealtime?.();
	});

	let activeTab = $state('ringkasan');
	let isMobileSidebarOpen = $state(false);
	let overviewRefreshSignal = $state(0);

	const tabLabels: Record<string, string> = {
		ringkasan: 'Ringkasan',
		'daftar-owner': 'Daftar Owner',
		'token-biaya': 'Token & Biaya',
		'provider-model-ai': 'Provider & Model AI',
		'kuota-paket': 'Kuota & Paket',
		'log-error': 'Log Error & Alert',
		'penangguhan-akun': 'Penangguhan Akun'
	};

	let currentLabel = $derived(tabLabels[activeTab] || 'Ringkasan');

	// Dynamic admin info from authenticated user session
	let currentEmail = $derived($authState.user?.email);
	let displayName = $derived(
		propAdminName || (currentEmail ? currentEmail.split('@')[0] : 'Admin')
	);
	let navbarAdminLabel = $derived(`System Admin · ${displayName}`);
	let sidebarAdminLabel = $derived(`${displayName} · Admin Meseid`);
	let computedInitials = $derived(
		propAdminInitials || (displayName ? displayName.slice(0, 2).toUpperCase() : 'AD')
	);

	function handleSelectTab(id: string) {
		activeTab = id;
	}

	function toggleMobileSidebar() {
		isMobileSidebarOpen = !isMobileSidebarOpen;
	}

	function closeMobileSidebar() {
		isMobileSidebarOpen = false;
	}

	function handleRefresh() {
		currentDateTime = formatAdminDateTime();
		checkAuth({ silent: true });
		bumpAllAdminDomains(true);
	}

	let helpNotice = $state<string | null>(null);

	function handleHelpClick() {
		helpNotice = 'Pusat Bantuan Admin Meseid: Dokumentasi operasional dan pelaporan kendala.';
		setTimeout(() => {
			if (helpNotice?.includes('Pusat Bantuan Admin')) helpNotice = null;
		}, 5000);
	}

	async function handleLogout() {
		if (onLogout) {
			onLogout();
		} else {
			await logoutUser('/');
		}
	}
	$effect(() => {
		activeTab;
		mainScrollEl?.scrollTo({ top: 0 });
	});
</script>

<svelte:head>
	<title>{currentLabel} - Meseid Admin</title>
</svelte:head>

{#if !isAuthorized}
	<div class="min-h-screen w-full flex flex-col items-center justify-center bg-[#ECEEEB] text-[#1B4332]">
		<div class="flex flex-col items-center gap-4">
			<MeseidBrandLogo class="h-9 w-auto animate-pulse" />
			<div class="flex items-center gap-2 text-xs text-[#55615B] font-inter">
				<svg class="w-4 h-4 animate-spin text-[#1B4332]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
					<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
				</svg>
				<span>Memverifikasi akses admin...</span>
			</div>
		</div>
	</div>
{:else}
	<!-- Warm Paper Shell v2 — Admin Console Edition -->
	<div data-shell="admin" class="h-screen w-full bg-[#ECEEEB] p-0 sm:p-2.5 lg:p-3.5 flex overflow-hidden text-[#1F2421] antialiased">
		<div class="flex-1 min-w-0 flex flex-col bg-white sm:rounded-2xl sm:border sm:border-[#E2E5E1] shadow-[0_2px_12px_rgba(24,41,32,0.05)] overflow-hidden">
			<!-- Signature 3px Deep Botanical Pine Console Accent Strip -->
			<div class="h-[3px] w-full bg-[#1B4332] shrink-0"></div>

			<div class="flex-1 min-h-0 flex overflow-hidden">
				<AdminSidebar
					{activeTab}
					{adminRoleTitle}
					{adminRoleSubtitle}
					adminName={sidebarAdminLabel}
					adminInitials={computedInitials}
					isOpen={isMobileSidebarOpen}
					onSelectTab={handleSelectTab}
					onClose={closeMobileSidebar}
					onLogout={handleLogout}
				/>

				<div class="flex-1 flex flex-col min-w-0 min-h-0">
					<AdminNavbar
						breadcrumb={`System Admin / ${currentLabel}`}
						adminName={navbarAdminLabel}
						dateText={currentDateTime}
						onRefresh={handleRefresh}
						onHelpClick={handleHelpClick}
						onToggleSidebar={toggleMobileSidebar}
					/>

					<main bind:this={mainScrollEl} class="flex-1 min-h-0 p-4 sm:p-6 md:p-7 bg-white overflow-y-auto">
						{#if activeTab === 'ringkasan'}
							<RingkasanRoot refreshSignal={overviewRefreshSignal} onNavigateTab={handleSelectTab} />
						{:else if activeTab === 'daftar-owner'}
							<DaftarOwnerRoot refreshSignal={overviewRefreshSignal} onNavigateTab={handleSelectTab} />
						{:else if activeTab === 'token-biaya'}
							<TokenBiayaRoot refreshSignal={overviewRefreshSignal} onNavigateTab={handleSelectTab} />
						{:else if activeTab === 'provider-model-ai'}
							<ProviderModelAiRoot refreshSignal={overviewRefreshSignal} />
						{:else if activeTab === 'kuota-paket'}
							<KuotaPaketRoot refreshSignal={overviewRefreshSignal} />
						{:else if activeTab === 'log-error'}
							<LogErrorRoot refreshSignal={overviewRefreshSignal} />
						{:else if activeTab === 'penangguhan-akun'}
							<PenangguhanAkunRoot refreshSignal={overviewRefreshSignal} />
						{:else}
							<EmptyState501 title="Coming Soon" code="501" />
						{/if}
					</main>
				</div>
			</div>
		</div>
	</div>

	{#if helpNotice}
		<div class="fixed bottom-6 right-6 z-50 max-w-sm flex items-start justify-between gap-3 px-4 py-3 bg-white border border-[#D5E2D9] text-[#1B4332] text-xs font-inter rounded-xl shadow-lg">
			<span>{helpNotice}</span>
			<button
				type="button"
				onclick={() => (helpNotice = null)}
				class="p-1 rounded-lg text-[#1B4332]/70 hover:bg-[#E9EFEA] hover:text-[#1B4332] shrink-0 cursor-pointer"
				title="Tutup bantuan"
				aria-label="Tutup bantuan"
			>
				<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
			</button>
		</div>
	{/if}
{/if}

