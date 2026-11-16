<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import { goto } from '$app/navigation';
	import UserSidebar from '../../components/UserSidebar.svelte';
	import UserNavbar from '../../components/UserNavbar.svelte';
	import EmptyState501 from '../../components/EmptyState501.svelte';
	import BotUnconfiguredBanner from './components/BotUnconfiguredBanner.svelte';
	import BerandaRoot from './beranda/BerandaRoot.svelte';
	import KanalRoot from './kanal/KanalRoot.svelte';
	import KnowledgeBaseRoot from './knowledge-base/KnowledgeBaseRoot.svelte';
	import PersonaBotRoot from './persona-bot/PersonaBotRoot.svelte';
	import JamOperasionalRoot from './jam-operasional/JamOperasionalRoot.svelte';
	import KeuanganRoot from './keuangan/KeuanganRoot.svelte';
	import DokumenRoot from './dokumen/DokumenRoot.svelte';
	import JadwalRoot from './jadwal/JadwalRoot.svelte';
	import LanggananRoot from './langganan/LanggananRoot.svelte';
	import PengaturanRoot from './pengaturan/PengaturanRoot.svelte';
	import { authState, checkAuth, logoutUser, requireAuth } from '../../auth/authStore';
	import { formatUserDateTime, getTimezoneCode } from '../../lib/dateTime';
	import { updateOwnerProfile } from './pengaturan/pengaturan-api.service';

	interface Props {
		businessName?: string;
		businessRole?: string;
		userName?: string;
		userRole?: string;
		onLogout?: () => void;
	}

	let {
		businessName: propBusinessName,
		businessRole = 'Owner · Pemilik usaha',
		userName: propUserName,
		userRole = 'Owner',
		onLogout
	}: Props = $props();

	let isAuthorized = $state(false);
	let isBotUnconfigured = $state(false);
	let isBannerDismissed = $state(false);
	let isTzBannerDismissed = $state(false);
	let isSyncingTz = $state(false);
	let detectedBrowserTz = $state('');
	// Option 1: Navbar clock consistently reflects user's local device/browser timezone (e.g. WITA)
	let currentDateTime = $state(formatUserDateTime());
	let clockInterval: ReturnType<typeof setInterval> | undefined;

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
				credentials: 'include'
			});
			if (res.ok) {
				const json = await res.json();
				const onboarding = json?.data?.onboarding;
				if (onboarding) {
					const hasCompleted = Boolean(onboarding.onboardingCompleted);
					const channels = onboarding.connectedChannels || [];
					// Bot dinyatakan belum diatur jika belum onboarding completed ATAU belum ada kanal bot terhubung
					isBotUnconfigured = !hasCompleted || channels.length === 0;
					return;
				}
			}
		} catch (e) {
			console.warn('Gagal memuat status konfigurasi bot:', e);
		}

		// Fallback dari authState
		if ($authState.owner) {
			isBotUnconfigured = !$authState.owner.onboarding_completed;
		}
	}

	onMount(async () => {
		// 1. Guard route: redirect if not logged in as owner
		const ok = await requireAuth('owner');
		if (ok) {
			isAuthorized = true;
			// Cek status bot jika authorized
			await checkBotConfigStatus();
		}

		// 2. Synchronize activeTab from URL search params if present
		if (typeof window !== 'undefined') {
			try {
				detectedBrowserTz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
			} catch {
				detectedBrowserTz = '';
			}
			const params = new URLSearchParams(window.location.search);
			const tabParam = params.get('tab');
			if (tabParam && tabLabels[tabParam]) {
				activeTab = tabParam;
			}
		}

		// 3. Real-time live clock ticking every second (auto-detects local browser timezone WITA/WIB/WIT)
		clockInterval = setInterval(() => {
			currentDateTime = formatUserDateTime();
		}, 1000);
	});

	onDestroy(() => {
		if (clockInterval) {
			clearInterval(clockInterval);
		}
	});

	let activeTab = $state('beranda');
	let isMobileSidebarOpen = $state(false);

	const tabLabels: Record<string, string> = {
		beranda: 'Beranda',
		kanal: 'Kanal',
		'knowledge-base': 'Knowledge Base',
		'persona-bot': 'Persona Bot',
		'jam-operasional': 'Jam Operasional',
		keuangan: 'Keuangan',
		dokumen: 'Dokumen',
		jadwal: 'Jadwal',
		langganan: 'Langganan',
		pengaturan: 'Pengaturan'
	};

	let currentLabel = $derived(tabLabels[activeTab] || 'Beranda');
	let breadcrumbText = $derived(`Owner · ${currentLabel}`);

	let computedBusinessName = $derived(
		propBusinessName || $authState.owner?.business_name || 'Bisnis Saya'
	);
	let computedUserName = $derived(
		propUserName || ($authState.user?.email ? $authState.user.email.split('@')[0] : 'Pemilik Usaha')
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

	let helpNotice = $state<string | null>(null);

	function handleHelpClick() {
		helpNotice = 'Pusat Bantuan Meseid: Silakan hubungi tim dukungan kami melalui email meseid@example.com atau Telegram.';
		setTimeout(() => {
			if (helpNotice?.includes('Pusat Bantuan Meseid')) helpNotice = null;
		}, 5000);
	}

	async function handleLogout() {
		if (onLogout) {
			onLogout();
		} else {
			await logoutUser('/');
		}
	}
</script>

<svelte:head>
	<title>Meseid Dashboard — {currentLabel}</title>
</svelte:head>

{#if !isAuthorized}
	<!-- Minimalist loading state while verifying owner authentication -->
	<div class="min-h-screen w-full flex flex-col items-center justify-center bg-[#FAFAFA] text-[#0E6B2B]">
		<div class="flex flex-col items-center gap-4">
			<img src="/panel/logo_horizontal.svg" alt="Meseid" class="h-9 w-auto animate-pulse" />
			<div class="flex items-center gap-2 text-sm text-[#4B5563] font-inter">
				<svg class="w-4 h-4 animate-spin text-[#0E6B2B]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
					<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
				</svg>
				<span>Memverifikasi akses...</span>
			</div>
		</div>
	</div>
{:else}
	<div class="min-h-screen w-full flex bg-[#FAFAFA] text-[#111111]">
		<!-- Reusable Desktop & Mobile Sidebar -->
		<UserSidebar
			{activeTab}
			businessName={computedBusinessName}
			{businessRole}
			userName={computedUserName}
			{userRole}
			isOpen={isMobileSidebarOpen}
			onSelectTab={handleSelectTab}
			onClose={closeMobileSidebar}
			onLogout={handleLogout}
		/>

		<!-- Main Workspace Area -->
		<div class="flex-1 flex flex-col min-w-0 min-h-screen">
			<!-- Reusable Top Navbar -->
			<UserNavbar
				breadcrumb={breadcrumbText}
				dateText={currentDateTime}
				onToggleSidebar={toggleMobileSidebar}
				onHelpClick={handleHelpClick}
			/>

			<!-- Canvas / Page Content -->
			<main class="flex-1 p-4 sm:p-6 md:p-8 bg-[#FAFAFA] overflow-y-auto">
				<!-- Warning Banner: Bot Belum Dikonfigurasi -->
				{#if isBotUnconfigured && !isBannerDismissed}
					<div class="w-full max-w-5xl mx-auto mb-6 animate-in fade-in duration-200">
						<BotUnconfiguredBanner
							onConfigureBot={() => goto('/overview')}
							onNavigateKanal={() => handleSelectTab('kanal')}
							onDismiss={() => (isBannerDismissed = true)}
						/>
					</div>
				{/if}

				<!-- Suggestion Banner: Deteksi Zona Waktu Perangkat Berbeda dari Default Asia/Jakarta -->
				{#if shouldSuggestTimezoneSync}
					<div class="w-full max-w-5xl mx-auto mb-6">
						<div class="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm">
							<span>
								Perangkat Anda terdeteksi berada di zona waktu
								<strong>{detectedBrowserTz} ({getTimezoneCode(detectedBrowserTz)})</strong>,
								sedangkan profil usaha masih memakai <strong>Asia/Jakarta (WIB)</strong>.
							</span>
							<div class="flex items-center gap-2 shrink-0">
								<button
									type="button"
									disabled={isSyncingTz}
									onclick={handleSyncBrowserTimezone}
									class="px-3 py-1.5 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#15803D] rounded-lg transition-colors cursor-pointer disabled:opacity-60"
								>
									{isSyncingTz ? 'Menyimpan...' : `Ubah ke ${getTimezoneCode(detectedBrowserTz)}`}
								</button>
								<button
									type="button"
									onclick={() => (isTzBannerDismissed = true)}
									class="px-2.5 py-1.5 text-xs text-amber-800 hover:bg-amber-100 rounded-lg cursor-pointer"
								>
									Nanti
								</button>
							</div>
						</div>
					</div>
				{/if}

				{#if activeTab === 'beranda'}
					<BerandaRoot
						businessName={computedBusinessName}
						userName={computedUserName}
						role={userRole}
						dateText={currentDateTime}
						onNavigateTab={handleSelectTab}
					/>
				{:else if activeTab === 'kanal'}
					<KanalRoot
						businessName={computedBusinessName}
						userName={computedUserName}
						role={userRole}
						dateText={currentDateTime}
					/>
				{:else if activeTab === 'knowledge-base'}
					<KnowledgeBaseRoot
						businessName={computedBusinessName}
						role={userRole}
						dateText={currentDateTime}
					/>
				{:else if activeTab === 'persona-bot'}
					<PersonaBotRoot
						businessName={computedBusinessName}
						role={userRole}
						dateText={currentDateTime}
					/>
				{:else if activeTab === 'jam-operasional'}
					<JamOperasionalRoot
						businessName={computedBusinessName}
						userName={computedUserName}
						role={userRole}
						dateText={currentDateTime}
					/>
				{:else if activeTab === 'keuangan'}
					<KeuanganRoot
						businessName={computedBusinessName}
						role={userRole}
						dateText={currentDateTime}
					/>
				{:else if activeTab === 'dokumen'}
					<DokumenRoot
						businessName={computedBusinessName}
						role={userRole}
						dateText={currentDateTime}
					/>
				{:else if activeTab === 'jadwal'}
					<JadwalRoot
						businessName={computedBusinessName}
						role={userRole}
						dateText={currentDateTime}
					/>
				{:else if activeTab === 'langganan'}
					<LanggananRoot
						businessName={computedBusinessName}
						role={userRole}
						dateText={currentDateTime}
					/>
				{:else if activeTab === 'pengaturan'}
					<PengaturanRoot
						businessName={computedBusinessName}
						userName={computedUserName}
						role={userRole}
						dateText={currentDateTime}
					/>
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
	</div>

	{#if helpNotice}
		<div class="fixed bottom-6 right-6 z-50 max-w-sm flex items-start justify-between gap-3 px-4 py-3 bg-white border border-[#C6F0C2] text-[#0E6B2B] text-xs font-inter rounded-xl shadow-lg">
			<span>{helpNotice}</span>
			<button
				type="button"
				onclick={() => (helpNotice = null)}
				class="text-[#0E6B2B]/70 hover:text-[#0E6B2B] font-bold shrink-0 cursor-pointer"
				aria-label="Tutup bantuan"
			>
				✕
			</button>
		</div>
	{/if}
{/if}

