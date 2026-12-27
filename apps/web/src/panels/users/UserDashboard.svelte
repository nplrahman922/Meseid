<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import { goto } from '$app/navigation';
	import UserSidebar from '../../components/UserSidebar.svelte';
	import UserNavbar from '../../components/UserNavbar.svelte';
	import MeseidBrandLogo from '../../components/MeseidBrandLogo.svelte';
	import CommandQuickJumpModal from '../../components/CommandQuickJumpModal.svelte';
	import EmptyState501 from '../../components/EmptyState501.svelte';
	import BotUnconfiguredBanner from './components/BotUnconfiguredBanner.svelte';
	import OwnerSuspendedScreen from './components/OwnerSuspendedScreen.svelte';
	import ProFeatureLockScreen from './components/ProFeatureLockScreen.svelte';
	import TimezoneSyncBanner from './components/TimezoneSyncBanner.svelte';
	import HelpCenterModal from './components/HelpCenterModal.svelte';
	import BerandaRoot from './beranda/BerandaRoot.svelte';
	import KanalRoot from './kanal/KanalRoot.svelte';
	import KnowledgeBaseRoot from './knowledge-base/KnowledgeBaseRoot.svelte';
	import PersonaBotRoot from './persona-bot/PersonaBotRoot.svelte';
	import JamOperasionalRoot from './jam-operasional/JamOperasionalRoot.svelte';
	import FollowupRoot from './followup/FollowupRoot.svelte';
	import KeuanganRoot from './keuangan/KeuanganRoot.svelte';
	import DokumenRoot from './dokumen/DokumenRoot.svelte';
	import JadwalRoot from './jadwal/JadwalRoot.svelte';
	import LanggananRoot from './langganan/LanggananRoot.svelte';
	import PengaturanRoot from './pengaturan/PengaturanRoot.svelte';
	import CopilotSidebarDrawer from './copilot/CopilotSidebarDrawer.svelte';
	import { copilotDrawerOpen, toggleCopilotDrawer } from './copilot/copilot.store';
	import { authState, checkAuth, logoutUser, requireAuth } from '../../auth/authStore';
	import { formatUserDateTime } from '../../lib/dateTime';
	import { updateOwnerProfile } from './pengaturan/pengaturan-api.service';
	import { bumpAllOwnerDomains, subscribeDomains } from '../../lib/realtime/refresh-store';
	import { startRealtimeSync } from '../../lib/realtime/sse-client';

	interface Props {
		businessName?: string;
		businessRole?: string;
		userName?: string;
		userRole?: string;
		initialTab?: string;
		onLogout?: () => void;
	}

	let {
		businessName: propBusinessName,
		businessRole = 'Owner · Pemilik usaha',
		userName: propUserName,
		userRole = 'Owner',
		initialTab,
		onLogout
	}: Props = $props();

	let isAuthorized = $state(false);
	let mainScrollEl = $state<HTMLElement | null>(null);
	let isBotUnconfigured = $state(false);
	let isBannerDismissed = $state(false);
	let isTzBannerDismissed = $state(false);
	let isSyncingTz = $state(false);
	let detectedBrowserTz = $state('');
	let currentDateTime = $state(formatUserDateTime());
	let clockInterval: ReturnType<typeof setInterval> | undefined;
	let stopRealtime: (() => void) | null = null;
	let unsubBannerRefresh: (() => void) | null = null;

	let shouldSuggestTimezoneSync = $derived(
		Boolean(
			detectedBrowserTz &&
				$authState.owner?.timezone === 'Asia/Jakarta' &&
				detectedBrowserTz !== 'Asia/Jakarta' &&
				!isTzBannerDismissed
		)
	);

	async function handleSyncBrowserTimezone() {
		if (!detectedBrowserTz || isSyncingTz) return;
		try {
			isSyncingTz = true;
			await updateOwnerProfile({ timezone: detectedBrowserTz });
			await checkAuth();
			isTzBannerDismissed = true;
		} catch (e) {
			console.warn('Gagal menyinkronkan zona waktu:', e);
		} finally {
			isSyncingTz = false;
		}
	}

	async function checkBotConfigStatus() {
		try {
			const res = await fetch('/api/owner/onboarding-status', {
				method: 'GET',
				headers: { Accept: 'application/json' },
				credentials: 'include',
				cache: 'no-store'
			});
			if (res.ok) {
				const json = await res.json();
				const onboarding = json?.onboarding || json?.data?.onboarding;
				if (onboarding) {
					const channels = onboarding.connectedChannels || [];
					// Tampilkan peringatan hanya jika belum ada kanal bot yang terhubung
					isBotUnconfigured = channels.length === 0;
					return;
				}
			}
		} catch (e) {
			console.warn('Gagal memuat status konfigurasi bot:', e);
		}

		if ($authState.owner) {
			isBotUnconfigured = false;
		}
	}

	onMount(async () => {
		const ok = await requireAuth('owner');
		if (ok) {
			isAuthorized = true;
			if ($authState.owner?.status !== 'suspended') {
				await checkBotConfigStatus();
			}
			stopRealtime = startRealtimeSync('owner', {
				onAuthInvalidated: () => {
					if ($authState.owner?.status !== 'suspended') checkBotConfigStatus();
				}
			});
			unsubBannerRefresh = subscribeDomains(['kanal', 'auth'], () => {
				if ($authState.owner?.status !== 'suspended') checkBotConfigStatus();
			});
		}

		if (typeof window !== 'undefined') {
			try {
				detectedBrowserTz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
			} catch {
				detectedBrowserTz = '';
			}
			const tabParam = new URLSearchParams(window.location.search).get('tab');
			if (tabParam && tabLabels[tabParam]) activeTab = tabParam;
		}

		clockInterval = setInterval(() => {
			currentDateTime = formatUserDateTime();
		}, 1000);
	});

	onDestroy(() => {
		if (clockInterval) clearInterval(clockInterval);
		stopRealtime?.();
		unsubBannerRefresh?.();
	});

	const tabLabels: Record<string, string> = {
		beranda: 'Beranda',
		kanal: 'Kanal',
		'knowledge-base': 'Knowledge Base',
		'persona-bot': 'Persona Bot',
		'jam-operasional': 'Jam Operasional',
		prospek: 'Prospek & Follow-Up',
		keuangan: 'Keuangan',
		dokumen: 'Dokumen',
		jadwal: 'Jadwal',
		langganan: 'Langganan',
		pengaturan: 'Pengaturan'
	};

	let activeTab = $state('beranda');
	let isMobileSidebarOpen = $state(false);

	$effect(() => {
		if (initialTab && tabLabels[initialTab]) {
			activeTab = initialTab;
		}
	});

	let currentLabel = $derived(tabLabels[activeTab] || 'Beranda');
	let breadcrumbText = $derived(`Owner / ${currentLabel}`);

	let computedBusinessName = $derived(
		propBusinessName || $authState.owner?.business_name || 'Bisnis Saya'
	);
	let computedUserName = $derived(
		propUserName ||
			$authState.owner?.owner_name?.trim() ||
			($authState.user?.email ? $authState.user.email.split('@')[0] : 'Pemilik Usaha')
	);
	let isPro = $derived(
		$authState.subscription?.plan_name?.toLowerCase() === 'pro' &&
			$authState.subscription?.status === 'active' &&
			(!$authState.subscription?.current_period_end ||
				new Date($authState.subscription.current_period_end).getTime() > Date.now())
	);

	function handleSelectTab(id: string) {
		activeTab = id;
		if (typeof window !== 'undefined' && window.history.replaceState) {
			const url = new URL(window.location.href);
			url.searchParams.set('tab', id);
			window.history.replaceState({}, '', url.toString());
		}
	}

	function toggleMobileSidebar() {
		isMobileSidebarOpen = !isMobileSidebarOpen;
	}

	function closeMobileSidebar() {
		isMobileSidebarOpen = false;
	}

	let isHelpModalOpen = $state(false);
	let isQuickJumpOpen = $state(false);

	function handleGlobalKeydown(e: KeyboardEvent) {
		if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
			e.preventDefault();
			isQuickJumpOpen = !isQuickJumpOpen;
		} else if (e.key === 'Escape' && isQuickJumpOpen) {
			isQuickJumpOpen = false;
		}
	}

	function handleHelpClick() {
		isHelpModalOpen = true;
	}

	function handleManualRefresh() {
		currentDateTime = formatUserDateTime();
		checkAuth({ silent: true });
		checkBotConfigStatus();
		bumpAllOwnerDomains(true);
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

<svelte:window onkeydown={handleGlobalKeydown} />

<svelte:head>
	<title>{currentLabel} - Meseid</title>
</svelte:head>

{#if !isAuthorized}
	<div class="min-h-screen w-full flex flex-col items-center justify-center bg-[#F3F3EE] text-[#1D5E37]">
		<div class="flex flex-col items-center gap-4">
			<MeseidBrandLogo class="h-9 w-auto animate-pulse" />
			<div class="flex items-center gap-2 text-xs text-[#6B726D] font-inter">
				<svg class="w-4 h-4 animate-spin text-[#1D5E37]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
					<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
				</svg>
				<span>Memverifikasi akses...</span>
			</div>
		</div>
	</div>
{:else if $authState.owner?.status === 'suspended'}
	<OwnerSuspendedScreen
		businessName={computedBusinessName}
		reason={$authState.owner?.suspended_reason}
		onLogout={handleLogout}
	/>
{:else}
	<!-- Warm Paper Shell v2 -->
	<div data-shell="owner" class="h-screen w-full bg-[#F3F3EE] p-0 sm:p-2.5 lg:p-3.5 flex overflow-hidden text-[#1F2421]">
		<div class="flex-1 min-w-0 flex bg-white sm:rounded-2xl sm:border sm:border-[#E5E5DF] shadow-[0_2px_12px_rgba(31,36,33,0.04)] overflow-hidden">
			<UserSidebar
				{activeTab}
				businessName={computedBusinessName}
				{businessRole}
				userName={computedUserName}
				{userRole}
				{isPro}
				isOpen={isMobileSidebarOpen}
				onSelectTab={handleSelectTab}
				onClose={closeMobileSidebar}
				onLogout={handleLogout}
			/>

			<div class="flex-1 flex flex-col min-w-0 min-h-0">
				<UserNavbar
					breadcrumb={breadcrumbText}
					dateText={currentDateTime}
					{isPro}
					isCopilotOpen={$copilotDrawerOpen}
					onToggleSidebar={toggleMobileSidebar}
					onToggleCopilot={toggleCopilotDrawer}
					onOpenSearch={() => (isQuickJumpOpen = true)}
					onHelpClick={handleHelpClick}
					onRefresh={handleManualRefresh}
				/>

				<main bind:this={mainScrollEl} class="flex-1 min-h-0 p-4 sm:p-6 md:p-7 bg-white overflow-y-auto">
				<!-- Warning Banner: Bot Belum Dikonfigurasi -->
				{#if isBotUnconfigured && !isBannerDismissed}
					<div class="w-full max-w-5xl mx-auto mb-6 animate-in fade-in duration-200">
						<BotUnconfiguredBanner
							onNavigateKanal={() => handleSelectTab('kanal')}
							onDismiss={() => (isBannerDismissed = true)}
						/>
					</div>
				{/if}

				<!-- Suggestion Banner: Deteksi Zona Waktu Perangkat Berbeda dari Default Asia/Jakarta -->
				{#if shouldSuggestTimezoneSync}
					<TimezoneSyncBanner
						detectedTimezone={detectedBrowserTz}
						isSyncing={isSyncingTz}
						onSync={handleSyncBrowserTimezone}
						onDismiss={() => (isTzBannerDismissed = true)}
					/>
				{/if}

				{#if activeTab === 'beranda'}
					<BerandaRoot businessName={computedBusinessName} userName={computedUserName} role={userRole} dateText={currentDateTime} onNavigateTab={handleSelectTab} />
				{:else if activeTab === 'kanal'}
					<KanalRoot businessName={computedBusinessName} userName={computedUserName} role={userRole} dateText={currentDateTime} />
				{:else if activeTab === 'knowledge-base'}
					<KnowledgeBaseRoot businessName={computedBusinessName} role={userRole} dateText={currentDateTime} />
				{:else if activeTab === 'persona-bot'}
					<PersonaBotRoot businessName={computedBusinessName} role={userRole} dateText={currentDateTime} />
				{:else if activeTab === 'jam-operasional'}
					<JamOperasionalRoot businessName={computedBusinessName} userName={computedUserName} role={userRole} dateText={currentDateTime} />
				{:else if (activeTab === 'keuangan' || activeTab === 'dokumen' || activeTab === 'prospek') && !isPro}
					<ProFeatureLockScreen feature={activeTab} onUpgrade={() => handleSelectTab('langganan')} onBack={() => handleSelectTab('beranda')} />
				{:else if activeTab === 'prospek'}
					<FollowupRoot />
				{:else if activeTab === 'keuangan'}
					<KeuanganRoot businessName={computedBusinessName} role={userRole} dateText={currentDateTime} />
				{:else if activeTab === 'dokumen'}
					<DokumenRoot businessName={computedBusinessName} role={userRole} dateText={currentDateTime} />
				{:else if activeTab === 'jadwal'}
					<JadwalRoot businessName={computedBusinessName} role={userRole} dateText={currentDateTime} />
				{:else if activeTab === 'langganan'}
					<LanggananRoot businessName={computedBusinessName} role={userRole} dateText={currentDateTime} />
				{:else if activeTab === 'pengaturan'}
					<PengaturanRoot businessName={computedBusinessName} userName={computedUserName} role={userRole} dateText={currentDateTime} />
				{:else}
					<div class="h-full min-h-[60vh] flex items-center justify-center">
						<EmptyState501
							title="Coming Soon"
							code="501"
						/>
					</div>
				{/if}
			</main>
		</div>

		<CopilotSidebarDrawer
			{activeTab}
			businessName={computedBusinessName}
			{isPro}
			onUpgradePro={() => handleSelectTab('langganan')}
		/>
		</div>
	</div>

	<CommandQuickJumpModal
		open={isQuickJumpOpen}
		{isPro}
		onSelectTab={handleSelectTab}
		onClose={() => (isQuickJumpOpen = false)}
	/>

	<HelpCenterModal
		isOpen={isHelpModalOpen}
		onClose={() => (isHelpModalOpen = false)}
		onNavigateTab={handleSelectTab}
	/>
{/if}

