<script lang="ts">
	import { onMount } from 'svelte';
	import JamOperasionalHeader from './components/JamOperasionalHeader.svelte';
	import WeeklyScheduleCard from './components/WeeklyScheduleCard.svelte';
	import ScheduleExceptionsCard from './components/ScheduleExceptionsCard.svelte';
	import OutOfHoursReplyCard from './components/OutOfHoursReplyCard.svelte';
	import AddExceptionModal from './components/AddExceptionModal.svelte';
	import { fetchJamOperasional, saveJamOperasional } from './jam-operasional-api.service';
	import { authState } from '../../../auth/authStore';
	import { subscribeDomains } from '../../../lib/realtime/refresh-store';
	import type { DaySchedule, ScheduleException, OutOfHoursConfig } from './jam-operasional.types';

	interface Props {
		businessName?: string;
		userName?: string;
		role?: string;
		dateText?: string;
	}

	let {
		businessName = 'Usaha Saya',
		userName = 'Owner',
		role = 'Owner',
		dateText = ''
	}: Props = $props();

	let isLoading = $state(true);
	let errorMessage = $state('');
	let toastMessage = $state('');

	let activeTimezone = $state('Asia/Jakarta');
	let adminBotName = $state('Admin Toko');
	let autoReplyEnabled = $state(true);
	let is24Hours = $state(true);

	let weeklySchedules = $state<DaySchedule[]>([
		{ id: 'mon', dayName: 'Senin', isOpen: true, openTime: '08:00', closeTime: '20:00' },
		{ id: 'tue', dayName: 'Selasa', isOpen: true, openTime: '08:00', closeTime: '20:00' },
		{ id: 'wed', dayName: 'Rabu', isOpen: true, openTime: '08:00', closeTime: '20:00' },
		{ id: 'thu', dayName: 'Kamis', isOpen: true, openTime: '08:00', closeTime: '20:00' },
		{ id: 'fri', dayName: 'Jumat', isOpen: true, openTime: '08:00', closeTime: '20:00' },
		{ id: 'sat', dayName: 'Sabtu', isOpen: true, openTime: '08:00', closeTime: '20:00' },
		{ id: 'sun', dayName: 'Minggu', isOpen: false, openTime: '08:00', closeTime: '20:00' }
	]);

	let scheduleExceptions = $state<ScheduleException[]>([]);
	let outOfHoursConfig = $state<OutOfHoursConfig>({
		isEnabled: true,
		message: ''
	});
	let hasUnsavedChanges = $state(false);

	// Modal State
	let isModalOpen = $state(false);
	let editingException = $state<ScheduleException | null>(null);

	function showToast(msg: string) {
		toastMessage = msg;
		setTimeout(() => {
			toastMessage = '';
		}, 3000);
	}

	async function loadConfig(options?: { silent?: boolean }) {
		try {
			if (!options?.silent) isLoading = true;
			const data = await fetchJamOperasional();
			activeTimezone = data.timezone || $authState.owner?.timezone || 'Asia/Jakarta';
			adminBotName = data.admin_bot_name || 'Admin Toko';
			autoReplyEnabled = data.auto_reply_enabled ?? true;

			if (data.business_hours) {
				is24Hours = data.business_hours.is24Hours ?? false;
				if (Array.isArray(data.business_hours.weekly) && data.business_hours.weekly.length > 0) {
					weeklySchedules = data.business_hours.weekly;
				}
				scheduleExceptions = data.business_hours.exceptions || [];
				if (data.business_hours.outOfHours) {
					outOfHoursConfig = data.business_hours.outOfHours;
				}
			} else {
				is24Hours = true;
			}
		} catch (err: any) {
			if (!options?.silent) {
				errorMessage = err.message || 'Gagal memuat konfigurasi jam operasional.';
			}
		} finally {
			if (!options?.silent) isLoading = false;
		}
	}

	$effect(() => {
		const authTz = $authState.owner?.timezone;
		if (authTz) activeTimezone = authTz;
	});

	onMount(() => {
		loadConfig();
		return subscribeDomains(['jam-operasional', 'auth'], () => {
			if (!hasUnsavedChanges) loadConfig({ silent: true });
		});
	});

	async function persistAll() {
		try {
			errorMessage = '';
			const updated = await saveJamOperasional({
				business_hours: {
					is24Hours,
					weekly: weeklySchedules,
					exceptions: scheduleExceptions,
					outOfHours: outOfHoursConfig
				},
				auto_reply_enabled: autoReplyEnabled
			});

			if (updated.business_hours) {
				is24Hours = updated.business_hours.is24Hours ?? false;
				weeklySchedules = updated.business_hours.weekly;
				scheduleExceptions = updated.business_hours.exceptions || [];
				outOfHoursConfig = updated.business_hours.outOfHours;
			}
			hasUnsavedChanges = false;
		} catch (err: any) {
			errorMessage = err.message || 'Gagal menyimpan perubahan. Silakan coba lagi.';
			throw err;
		}
	}

	async function handleSaveWeekly() {
		await persistAll();
		showToast('Jadwal mingguan berhasil disimpan.');
	}

	async function handleSaveOutOfHours() {
		await persistAll();
		showToast('Pengaturan balasan luar jam berhasil disimpan.');
	}

	function handleOpenAddException() {
		editingException = null;
		isModalOpen = true;
	}

	function handleOpenEditException(item: ScheduleException) {
		editingException = item;
		isModalOpen = true;
	}

	async function handleSaveExceptionFromModal(item: ScheduleException) {
		const idx = scheduleExceptions.findIndex((e) => e.id === item.id);
		if (idx >= 0) {
			scheduleExceptions[idx] = item;
		} else {
			scheduleExceptions = [...scheduleExceptions, item];
		}
		try {
			await persistAll();
			showToast('Pengecualian tanggal berhasil diperbarui.');
		} catch {
			// error message is set in persistAll
		}
	}

	async function handleDeleteException(id: string) {
		scheduleExceptions = scheduleExceptions.filter((e) => e.id !== id);
		try {
			await persistAll();
			showToast('Pengecualian tanggal telah dihapus.');
		} catch {
			// error message is set in persistAll
		}
	}
</script>

<div class="w-full max-w-5xl mx-auto space-y-6 pb-12">
	<!-- 1. Header with Timezone and Operating Policy Banner -->
	<JamOperasionalHeader
		{businessName}
		{userName}
		{role}
		{dateText}
		timezone={activeTimezone}
	/>

	{#if toastMessage}
		<div class="flex items-center gap-2 p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs sm:text-sm font-inter rounded-xl animate-in fade-in duration-200">
			<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
				<polyline points="22 4 12 14.01 9 11.01" />
			</svg>
			<span>{toastMessage}</span>
		</div>
	{/if}

	{#if errorMessage}
		<div class="flex items-center gap-2 p-3 bg-red-50 border border-red-200 text-red-700 text-xs sm:text-sm font-inter rounded-xl animate-in fade-in duration-200">
			<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
				<line x1="12" y1="9" x2="12" y2="13" />
				<line x1="12" y1="17" x2="12.01" y2="17" />
			</svg>
			<span>{errorMessage}</span>
		</div>
	{/if}

	{#if isLoading}
		<div class="p-12 text-center text-xs sm:text-sm font-inter text-[#6B726D] bg-white rounded-2xl border border-[#E5E5DF]">
			Memuat konfigurasi jam operasional toko...
		</div>
	{:else}
		<!-- 2. Two-Column Layout -->
		<div class="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
			<!-- Left Column: Weekly Schedule Card (7 Days) -->
			<WeeklyScheduleCard
				bind:schedules={weeklySchedules}
				bind:is24Hours
				bind:hasUnsavedChanges
				onSave={handleSaveWeekly}
			/>

			<!-- Right Column: Exceptions & Out-of-hours Reply -->
			<div class="space-y-6">
				<ScheduleExceptionsCard
					exceptions={scheduleExceptions}
					onAddException={handleOpenAddException}
					onEditException={handleOpenEditException}
					onDeleteException={handleDeleteException}
				/>
				<OutOfHoursReplyCard
					bind:config={outOfHoursConfig}
					botName={adminBotName}
					onSave={handleSaveOutOfHours}
				/>
			</div>
		</div>
	{/if}

	<!-- Modal Tambah / Edit Pengecualian Tanggal -->
	<AddExceptionModal
		isOpen={isModalOpen}
		{editingException}
		onClose={() => (isModalOpen = false)}
		onSave={handleSaveExceptionFromModal}
	/>
</div>
