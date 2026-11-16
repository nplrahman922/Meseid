<script lang="ts">
	import { onMount } from 'svelte';
	import JadwalHeader from './components/JadwalHeader.svelte';
	import JadwalNavTabs from './components/JadwalNavTabs.svelte';
	import GoogleCalendarSyncCard from './components/GoogleCalendarSyncCard.svelte';
	import KalenderBulanCard from './components/KalenderBulanCard.svelte';
	import RincianJadwalGrid from './components/RincianJadwalGrid.svelte';
	import PermintaanPembeliSection from './components/PermintaanPembeliSection.svelte';
	import AddScheduleModal from './components/AddScheduleModal.svelte';
	import EventDetailModal from './components/EventDetailModal.svelte';
	import ProposeTimeModal from './components/ProposeTimeModal.svelte';
	import ScheduleReminderCard from './components/ScheduleReminderCard.svelte';
	import CustomerBookingSettingsCard from './components/CustomerBookingSettingsCard.svelte';
	import type {
		CalendarViewMode,
		ConfirmedEvent,
		OrderInquiry,
		GoogleCalendarState,
		GoogleCalendarOption,
		ReminderSettingsState,
		BookingSettingsState,
	} from './jadwal.types';
	import {
		DEFAULT_BOOKING_SETTINGS,
		fetchBookingSettings,
		updateBookingSettings,
	} from './booking-settings-api.service';
	import {
		DEFAULT_REMINDER_SETTINGS,
		fetchReminderSettings,
		updateReminderSettings,
		updatePerScheduleReminder,
	} from './reminder-api.service';
	import {
		fetchGoogleStatus,
		fetchSchedules,
		fetchBookings,
		createSchedule,
		deleteSchedule,
		respondBooking,
		proposeBookingTime,
		triggerGoogleSync,
		fetchGoogleCalendars,
		selectGoogleCalendar,
		disconnectGoogleCalendar,
	} from './jadwal-api.service';

	interface Props {
		businessName?: string;
		role?: string;
		dateText?: string;
	}

	let {
		businessName = 'Usaha Anda',
		role = 'Owner',
		dateText = ''
	}: Props = $props();

	let currentViewMode = $state<CalendarViewMode>('bulan');
	let selectedDateStr = $state<string | null>(null);
	let toastMessage = $state('');
	let isAddModalOpen = $state(false);
	let isDetailModalOpen = $state(false);
	let isProposeModalOpen = $state(false);
	let selectedEvent = $state<ConfirmedEvent | null>(null);
	let selectedInquiry = $state<OrderInquiry | null>(null);
	let isSyncing = $state(false);
	let hasAttemptedAutoSync = $state(false);

	let googleState = $state<GoogleCalendarState>({
		connected: false,
		calendarId: 'primary',
		accountEmail: null,
		timezone: 'Asia/Jakarta',
		scopes: [],
		hasCalendarScope: false,
		lastSyncedAt: null,
	});

	let googleCalendars = $state<GoogleCalendarOption[]>([]);
	let confirmedEvents = $state<ConfirmedEvent[]>([]);
	let customerInquiries = $state<OrderInquiry[]>([]);
	let reminderSettings = $state<ReminderSettingsState>({ ...DEFAULT_REMINDER_SETTINGS });
	let bookingSettings = $state<BookingSettingsState>({ ...DEFAULT_BOOKING_SETTINGS });

	function showToast(msg: string) {
		toastMessage = msg;
		setTimeout(() => {
			if (toastMessage === msg) toastMessage = '';
		}, 4000);
	}

	async function loadAllData(checkAutoSync = false) {
		try {
			const gStatus = await fetchGoogleStatus().catch(() => googleState);
			googleState = gStatus;
			const tz = gStatus.timezone || 'Asia/Jakarta';

			const [scheds, inqs, cals, remCfg, bookCfg] = await Promise.all([
				fetchSchedules(undefined, undefined, tz).catch(() => []),
				fetchBookings(undefined, tz).catch(() => []),
				gStatus.connected ? fetchGoogleCalendars().catch(() => []) : Promise.resolve([]),
				fetchReminderSettings().catch(() => reminderSettings),
				fetchBookingSettings().catch(() => bookingSettings),
			]);
			confirmedEvents = scheds;
			customerInquiries = inqs;
			googleCalendars = cals;
			reminderSettings = remCfg;
			bookingSettings = bookCfg;

			if (checkAutoSync && gStatus.connected && !hasAttemptedAutoSync) {
				hasAttemptedAutoSync = true;
				const lastMs = gStatus.lastSyncedAt ? new Date(gStatus.lastSyncedAt).getTime() : 0;
				const isStale = !lastMs || Date.now() - lastMs > 5 * 60 * 1000;
				if (isStale) {
					await handleGoogleSync(true);
				}
			}
		} catch (err: any) {
			console.error('Gagal memuat data jadwal:', err);
		}
	}

	onMount(() => {
		if (typeof window !== 'undefined') {
			const url = new URL(window.location.href);
			const gErr = url.searchParams.get('google_error');
			if (gErr) {
				showToast(`Koneksi Google gagal (${gErr}). Silakan coba hubungkan ulang.`);
				url.searchParams.delete('google_error');
				window.history.replaceState({}, '', url.toString());
			}
		}
		loadAllData(true);
	});

	async function handleGoogleSync(silent = false) {
		try {
			isSyncing = true;
			const msg = await triggerGoogleSync();
			if (!silent) showToast(msg);
			await loadAllData(false);
		} catch (err: any) {
			showToast(`Gagal sinkronisasi: ${err.message}`);
		} finally {
			isSyncing = false;
		}
	}

	async function handleSelectCalendar(calendarId: string) {
		try {
			await selectGoogleCalendar(calendarId);
			showToast('Kalender utama Google berhasil diubah. Menyinkronkan...');
			await handleGoogleSync(false);
		} catch (err: any) {
			showToast(`Gagal memilih kalender: ${err.message}`);
		}
	}

	async function handleDisconnectGoogle() {
		try {
			await disconnectGoogleCalendar();
			googleCalendars = [];
			showToast('Koneksi Google Calendar telah diputuskan.');
			await loadAllData(false);
		} catch (err: any) {
			showToast(`Gagal memutus koneksi Google: ${err.message}`);
		}
	}

	async function handleSaveNewSchedule(data: {
		title: string;
		start_at: string;
		end_at: string;
		description?: string;
		reminder_minutes_override?: number[] | null;
		notify_on_start_override?: boolean | null;
	}) {
		await createSchedule(data);
		showToast('Jadwal baru berhasil ditambahkan dan pengingat otomatis dijadwalkan!');
		await loadAllData(false);
	}

	async function handleSaveReminderSettings(next: Partial<ReminderSettingsState>) {
		try {
			const updated = await updateReminderSettings(next);
			reminderSettings = updated;
			showToast('Pengaturan default pengingat berhasil disimpan.');
		} catch (err: any) {
			showToast(`Gagal menyimpan pengingat: ${err.message}`);
		}
	}

	async function handleSaveBookingSettings(next: Partial<BookingSettingsState>) {
		try {
			const updated = await updateBookingSettings(next);
			bookingSettings = updated;
			showToast('Pengaturan booking tamu & notifikasi owner berhasil disimpan.');
		} catch (err: any) {
			showToast(`Gagal menyimpan pengaturan booking: ${err.message}`);
		}
	}

	async function handleUpdateScheduleReminder(
		id: string,
		payload: { reminder_minutes_override: number[] | null; notify_on_start_override?: boolean | null }
	) {
		try {
			await updatePerScheduleReminder(id, payload);
			showToast('Pengingat khusus agenda berhasil diperbarui!');
			await loadAllData(false);
			selectedEvent = confirmedEvents.find((ev) => ev.id === id) || selectedEvent;
		} catch (err: any) {
			showToast(`Gagal memperbarui pengingat: ${err.message}`);
		}
	}

	async function handleDeleteSchedule(id: string) {
		try {
			await deleteSchedule(id);
			showToast('Jadwal berhasil dibatalkan/dihapus.');
			await loadAllData(false);
		} catch (err: any) {
			showToast(`Gagal menghapus: ${err.message}`);
		}
	}

	async function handleInquiryAction(id: string, action: string) {
		if (action === 'usul_waktu') {
			const found = customerInquiries.find((i) => i.id === id) || null;
			if (found) {
				selectedInquiry = found;
				isProposeModalOpen = true;
			}
			return;
		}

		if (action === 'setujui' || action === 'setujui_ubah') {
			try {
				await respondBooking(id, 'approve');
				showToast('Pesanan disetujui dan jadwal otomatis masuk ke kalender!');
				await loadAllData(false);
			} catch (err: any) {
				showToast(`Gagal menyetujui: ${err.message}`);
			}
		} else if (action === 'tolak') {
			try {
				await respondBooking(id, 'reject');
				showToast('Permintaan pesanan ditolak.');
				await loadAllData(false);
			} catch (err: any) {
				showToast(`Gagal menolak: ${err.message}`);
			}
		}
	}

	async function handleProposeTimeSubmit(
		bookingId: string,
		payload: { proposedStartAt: string; proposedEndAt: string; note?: string }
	) {
		await proposeBookingTime(bookingId, payload);
		showToast('Usulan waktu alternatif telah dikirim ke pembeli.');
		await loadAllData(false);
	}
</script>

<div class="max-w-6xl mx-auto space-y-6 sm:space-y-8">
	<JadwalHeader {businessName} {role} {dateText} />

	<GoogleCalendarSyncCard
		state={googleState}
		calendars={googleCalendars}
		onSync={() => handleGoogleSync(false)}
		onSelectCalendar={handleSelectCalendar}
		onDisconnect={handleDisconnectGoogle}
		{isSyncing}
	/>

	<ScheduleReminderCard
		settings={reminderSettings}
		onSave={handleSaveReminderSettings}
	/>

	<JadwalNavTabs
		activeMode={currentViewMode}
		onSelectMode={(mode) => (currentViewMode = mode)}
		onAddSchedule={() => (isAddModalOpen = true)}
	/>

	{#if currentViewMode === 'bulan'}
		<KalenderBulanCard
			events={confirmedEvents}
			{selectedDateStr}
			onSelectDate={(dateStr) => {
				selectedDateStr = selectedDateStr === dateStr ? null : dateStr;
			}}
		/>
	{/if}

	<RincianJadwalGrid
		events={confirmedEvents}
		{selectedDateStr}
		onClearDateFilter={() => (selectedDateStr = null)}
		onSelectEvent={(ev) => {
			selectedEvent = ev;
			isDetailModalOpen = true;
		}}
		onDeleteEvent={handleDeleteSchedule}
	/>

	<CustomerBookingSettingsCard
		settings={bookingSettings}
		onSave={handleSaveBookingSettings}
	/>

	<PermintaanPembeliSection
		inquiries={customerInquiries}
		onAction={handleInquiryAction}
	/>

	<AddScheduleModal
		isOpen={isAddModalOpen}
		ownerTimezone={googleState.timezone || 'Asia/Jakarta'}
		defaultLeadMinutes={reminderSettings.lead_minutes}
		onClose={() => (isAddModalOpen = false)}
		onSubmit={handleSaveNewSchedule}
	/>

	<EventDetailModal
		isOpen={isDetailModalOpen}
		event={selectedEvent}
		defaultLeadMinutes={reminderSettings.lead_minutes}
		onClose={() => (isDetailModalOpen = false)}
		onDelete={handleDeleteSchedule}
		onUpdateReminder={handleUpdateScheduleReminder}
	/>

	<ProposeTimeModal
		isOpen={isProposeModalOpen}
		inquiry={selectedInquiry}
		ownerTimezone={googleState.timezone || 'Asia/Jakarta'}
		onClose={() => {
			isProposeModalOpen = false;
			selectedInquiry = null;
		}}
		onSubmit={handleProposeTimeSubmit}
	/>

	{#if toastMessage}
		<div class="fixed bottom-6 right-6 z-50 bg-[#111111] text-white text-xs px-4 py-2.5 rounded-xl shadow-lg border border-gray-700 animate-fade-in font-mono">
			{toastMessage}
		</div>
	{/if}
</div>
