<script lang="ts">
	import { onMount } from 'svelte';
	import BerandaHeader from './components/BerandaHeader.svelte';
	import MetricsCardsGrid from './components/MetricsCardsGrid.svelte';
	import ChannelSummaryGrid from './components/ChannelSummaryGrid.svelte';
	import WeeklyFinanceCard from './components/WeeklyFinanceCard.svelte';
	import RecentActivityCard from './components/RecentActivityCard.svelte';
	import UpcomingSchedulesCard from './components/UpcomingSchedulesCard.svelte';
	import { fetchSchedules, fetchBookings, fetchGoogleStatus } from '../jadwal/jadwal-api.service';
	import { fetchKanalStatus } from '../kanal/kanal-bot.service';
	import type { ChannelMiniStatus, UpcomingScheduleItem } from './beranda.types';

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

	let upcomingSchedules = $state<UpcomingScheduleItem[]>([]);
	let conflictWarning = $state('');
	let channels = $state<ChannelMiniStatus[]>([
		{ channel: 'whatsapp', name: 'WhatsApp', status: 'disconnected', detail: 'Memeriksa status...' },
		{ channel: 'telegram', name: 'Telegram', status: 'disconnected', detail: 'Memeriksa status...' },
		{ channel: 'google', name: 'Google', status: 'disconnected', detail: 'Memeriksa status...' },
	]);

	onMount(async () => {
		const [gStatus, kanalRes] = await Promise.all([
			fetchGoogleStatus().catch(() => null),
			fetchKanalStatus().catch(() => null),
		]);

		const tz = gStatus?.timezone || 'Asia/Jakarta';
		const [scheds, bookings] = await Promise.all([
			fetchSchedules(new Date().toISOString(), undefined, tz).catch(() => []),
			fetchBookings('pending', tz).catch(() => []),
		]);

		upcomingSchedules = scheds.slice(0, 4).map((s) => ({
			id: s.id,
			title: s.title,
			timeRange: `${s.dateText} · ${s.timeRange}`,
			statusOrType: s.source === 'booking' ? 'Booking Pelanggan' : 'Terkonfirmasi',
		}));

		const collisionCount = bookings.filter((b) => b.hasCollision).length;
		if (collisionCount > 0) {
			conflictWarning = `${collisionCount} permintaan bentrok perlu ditinjau.`;
		} else if (bookings.length > 0) {
			conflictWarning = `${bookings.length} permintaan baru menunggu konfirmasi.`;
		} else {
			conflictWarning = '';
		}

		const wa = kanalRes?.data?.whatsapp;
		const tg = kanalRes?.data?.telegram;
		channels = [
			{
				channel: 'whatsapp',
				name: 'WhatsApp',
				status: wa?.status === 'connected' ? 'connected' : 'disconnected',
				detail: wa?.status === 'connected' ? (wa.phoneNumber || 'Terhubung') : 'Belum terhubung',
			},
			{
				channel: 'telegram',
				name: 'Telegram',
				status: tg?.status === 'connected' ? 'connected' : 'disconnected',
				detail: tg?.status === 'connected' ? (tg.botUsername || 'Terhubung') : 'Belum terhubung',
			},
			{
				channel: 'google',
				name: 'Google',
				status: gStatus?.connected ? 'connected' : 'disconnected',
				detail: gStatus?.connected
					? `Calendar (${gStatus.calendarId || 'primary'})`
					: 'Belum terhubung',
			},
		];
	});

	function handleNavigate(tabId: string) {
		if (onNavigateTab) {
			onNavigateTab(tabId);
		}
	}
</script>

<div class="w-full max-w-5xl mx-auto space-y-6 pb-12">
	<!-- 1. Header with Greeting and Decorative Slider Line -->
	<BerandaHeader
		{businessName}
		{userName}
		{role}
		{dateText}
	/>

	<!-- 2. Four Metrics Cards Grid (Transaksi, Kas, Pesan, Token) -->
	<MetricsCardsGrid />

	<!-- 3. Three Channel Summary Mini Cards (WhatsApp, Telegram, Google) -->
	<ChannelSummaryGrid {channels} />

	<!-- 4. Two-Column Middle Section: Laporan Minggu Ini & Aktivitas Terbaru -->
	<div class="grid grid-cols-1 md:grid-cols-2 gap-6">
		<WeeklyFinanceCard onViewFinance={() => handleNavigate('keuangan')} />
		<RecentActivityCard />
	</div>

	<!-- 5. Bottom Section: Jadwal Mendatang & Conflict Warning -->
	<UpcomingSchedulesCard
		schedules={upcomingSchedules}
		{conflictWarning}
		onOpenSchedules={() => handleNavigate('jadwal')}
	/>
</div>
