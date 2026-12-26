<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import BerandaHeader from './components/BerandaHeader.svelte';
	import FirstTimeOnboardingBanner from './components/FirstTimeOnboardingBanner.svelte';
	import MetricsCardsGrid from './components/MetricsCardsGrid.svelte';
	import ChannelSummaryGrid from './components/ChannelSummaryGrid.svelte';
	import WeeklyFinanceCard from './components/WeeklyFinanceCard.svelte';
	import RecentActivityCard from './components/RecentActivityCard.svelte';
	import UpcomingSchedulesCard from './components/UpcomingSchedulesCard.svelte';
	import ActionQueueCard from './components/ActionQueueCard.svelte';
	import { authState, checkAuth } from '../../../auth/authStore';
	import { subscribeDomains } from '../../../lib/realtime/refresh-store';
	import { dismissOnboardingOffer } from '../overview/overview-api.service';
	import { fetchSchedules, fetchBookings, fetchGoogleStatus } from '../jadwal/jadwal-api.service';
	import { fetchKanalStatus } from '../kanal/kanal-bot.service';
	import { fetchBillingSummary } from '../langganan/langganan-api.service';
	import { fetchBerandaSummary } from './beranda-api.service';
	import type {
		BerandaBillingSnapshot,
		BerandaMetrics,
		BerandaSummaryResponse,
		ChannelMiniStatus,
		UpcomingScheduleItem
	} from './beranda.types';

	interface Props {
		businessName?: string;
		userName?: string;
		role?: string;
		dateText?: string;
		onNavigateTab?: (tabId: string) => void;
	}

	let {
		businessName = 'Bisnis Saya',
		userName = 'Owner',
		role = 'Owner',
		dateText = '',
		onNavigateTab
	}: Props = $props();

	let loading = $state(true);
	let loadError = $state('');
	let dismissingOnboarding = $state(false);
	let onboardingOfferDismissed = $state(false);
	let showFirstTimeOnboarding = $derived(
		Boolean($authState.owner?.onboarding_offer_pending) && !onboardingOfferDismissed
	);
	let summary = $state<BerandaSummaryResponse | null>(null);
	let billing = $state<BerandaBillingSnapshot | null>(null);
	let upcomingSchedules = $state<UpcomingScheduleItem[]>([]);
	let conflictWarning = $state('');
	let channels = $state<ChannelMiniStatus[]>([
		{ channel: 'whatsapp', name: 'WhatsApp', status: 'disconnected', detail: 'Memeriksa status...' },
		{ channel: 'telegram', name: 'Telegram', status: 'disconnected', detail: 'Memeriksa status...' },
		{ channel: 'google', name: 'Google & Jam Layanan', status: 'disconnected', detail: 'Memeriksa status...' }
	]);

	const metrics = $derived<BerandaMetrics | null>(
		summary
			? {
					...summary.metrics,
					monthLabel: summary.period.monthLabel,
					timezone: summary.timezone
				}
			: null
	);

	const disconnectedChannelsCount = $derived(
		channels.filter((c) => c.channel !== 'google' && c.status === 'disconnected').length
	);

	async function loadBeranda(options?: { silent?: boolean }) {
		if (!options?.silent) loading = true;
		loadError = '';
		try {
			const [berandaRes, billingRes, gStatus, kanalRes] = await Promise.all([
				fetchBerandaSummary().catch((err) => {
					loadError = err?.message || 'Sebagian ringkasan gagal dimuat.';
					return null;
				}),
				fetchBillingSummary().catch(() => null),
				fetchGoogleStatus().catch(() => null),
				fetchKanalStatus().catch(() => null)
			]);

			summary = berandaRes;
			billing = billingRes;

			const tz = berandaRes?.timezone || gStatus?.timezone || 'Asia/Jakarta';
			const [scheds, bookings] = await Promise.all([
				fetchSchedules(new Date().toISOString(), undefined, tz).catch(() => []),
				fetchBookings('pending', tz).catch(() => [])
			]);

			upcomingSchedules = scheds.slice(0, 4).map((s) => ({
				id: s.id,
				title: s.title,
				timeRange: `${s.dateText} · ${s.timeRange}`,
				statusOrType: s.source === 'booking' ? 'Booking Pelanggan' : 'Terkonfirmasi'
			}));

			const collisionCount = bookings.filter((b) => b.hasCollision).length;
			if (collisionCount > 0) {
				conflictWarning = `${collisionCount} pengajuan reservasi bentrok perlu ditinjau.`;
			} else if (bookings.length > 0) {
				conflictWarning = `${bookings.length} pengajuan reservasi menunggu persetujuan.`;
			} else {
				conflictWarning = '';
			}

			if (summary) {
				summary = {
					...summary,
					actionQueue: {
						...summary.actionQueue,
						pendingBookingsCount: bookings.length,
						collisionBookingsCount: collisionCount
					}
				};
			}

			const wa = kanalRes?.data?.whatsapp;
			const tg = kanalRes?.data?.telegram;
			const hoursDetail = berandaRes?.storeStatus
				? `${berandaRes.storeStatus.hoursLabel} · Reservasi: ${berandaRes.storeStatus.customerBookingEnabled ? 'Aktif' : 'Nonaktif'}`
				: undefined;

			channels = [
				{
					channel: 'whatsapp',
					name: 'WhatsApp Bot',
					status: wa?.status === 'connected' ? 'connected' : 'disconnected',
					detail: wa?.status === 'connected' ? `${wa.phoneNumber || 'Terhubung'} · Siap melayani` : 'Belum terhubung'
				},
				{
					channel: 'telegram',
					name: 'Telegram Bot',
					status: tg?.status === 'connected' ? 'connected' : 'disconnected',
					detail: tg?.status === 'connected' ? `${tg.botUsername || 'Terhubung'} · Aktif menerima pesan` : 'Belum terhubung'
				},
				{
					channel: 'google',
					name: 'Google & Jam Layanan',
					status: gStatus?.connected ? 'connected' : 'disconnected',
					detail: gStatus?.connected
						? `Google Calendar (${!gStatus.calendarId || gStatus.calendarId === 'primary' ? 'Utama' : gStatus.calendarId})`
						: 'Google Calendar belum terhubung',
					badgeText: hoursDetail
				}
			];
		} finally {
			if (!options?.silent) loading = false;
		}
	}

	onMount(() => {
		loadBeranda();
		return subscribeDomains(
			['beranda', 'kanal', 'keuangan', 'jadwal', 'kb', 'langganan', 'dokumen', 'pengaturan'],
			() => loadBeranda({ silent: true })
		);
	});

	function handleNavigate(tabId: string) {
		onNavigateTab?.(tabId);
	}

	function handleStartOnboarding() {
		goto('/overview');
	}

	async function handleDismissOnboarding() {
		if (dismissingOnboarding) return;
		dismissingOnboarding = true;
		try {
			await dismissOnboardingOffer();
			onboardingOfferDismissed = true;
			await checkAuth({ silent: true });
		} finally {
			dismissingOnboarding = false;
		}
	}
</script>

<div class="w-full max-w-5xl mx-auto space-y-6 pb-12">
	<BerandaHeader
		{businessName}
		{userName}
		{role}
		{dateText}
		{loading}
		onOpenFinance={() => handleNavigate('keuangan')}
		onOpenKanal={() => handleNavigate('kanal')}
		onRefresh={() => loadBeranda()}
	/>

	{#if showFirstTimeOnboarding}
		<FirstTimeOnboardingBanner
			dismissing={dismissingOnboarding}
			onStart={handleStartOnboarding}
			onDismiss={handleDismissOnboarding}
		/>
	{/if}

	{#if loadError}
		<div class="px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
			{loadError}
		</div>
	{/if}

	<MetricsCardsGrid
		{metrics}
		{billing}
		unresolvedKbCount={summary?.actionQueue?.unresolvedKbCount ?? 0}
		{loading}
		onOpenFinance={() => handleNavigate('keuangan')}
		onOpenKanal={() => handleNavigate('kanal')}
		onOpenBilling={() => handleNavigate('langganan')}
	/>

	<ChannelSummaryGrid
		{channels}
		onOpenChannel={(ch) => handleNavigate(ch === 'google' ? 'jadwal' : 'kanal')}
	/>

	<div class="grid grid-cols-1 md:grid-cols-2 gap-6">
		<WeeklyFinanceCard
			summary={summary?.weeklyFinance ?? null}
			{loading}
			onViewFinance={() => handleNavigate('keuangan')}
		/>
		<RecentActivityCard
			activities={summary?.recentActivities ?? []}
			timezone={summary?.timezone || 'Asia/Jakarta'}
			{loading}
			onOpenTab={handleNavigate}
		/>
	</div>

	<div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
		<div class="lg:col-span-2">
			<UpcomingSchedulesCard
				schedules={upcomingSchedules}
				{conflictWarning}
				{loading}
				onOpenSchedules={() => handleNavigate('jadwal')}
			/>
		</div>
		<ActionQueueCard
			queue={summary?.actionQueue ?? null}
			{disconnectedChannelsCount}
			onOpenTab={handleNavigate}
		/>
	</div>
</div>
