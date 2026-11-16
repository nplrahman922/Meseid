<script lang="ts">
	import type { GoogleIntegrationState } from '../kanal.types';

	interface Props {
		integrationState?: GoogleIntegrationState;
		businessName?: string;
		onConnect?: () => void;
		onManagePermissions?: () => void;
		onRevokeAccess?: () => void;
	}

	let {
		integrationState = $bindable({
			status: 'disconnected',
			accountEmail: '',
			accountType: 'Akun Google Workspace / Gmail',
			calendarId: 'primary',
			timezone: 'Asia/Jakarta',
			lastSyncedAt: '-',
			calendarEnabled: false,
			driveEnabled: false,
			gmailEnabled: false
		}),
		businessName = 'Usaha Anda',
		onConnect,
		onManagePermissions,
		onRevokeAccess
	}: Props = $props();

	let isConnected = $derived(integrationState.status === 'connected');

	function handleConnect() {
		if (onConnect) {
			onConnect();
		} else {
			window.location.href = '/api/auth/google?features=calendar&returnUrl=/dashboard?tab=kanal';
		}
	}
</script>

<div class="bg-white rounded-2xl border border-[#E5E7EB] p-5 sm:p-6 space-y-6 shadow-xs">
	<!-- Card Title & Status Badge -->
	<div class="flex items-center justify-between gap-2">
		<h2 class="text-base sm:text-lg font-intel font-medium text-[#111111]">
			Google - Izin seperlunya
		</h2>
		{#if isConnected}
			<span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-intel font-medium bg-[#E8F9E6] text-[#0E6B2B] border border-[#C6F0C2]">
				<span class="w-1.5 h-1.5 rounded-full bg-[#1ED10E]"></span>
				Google terhubung
			</span>
		{:else}
			<span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-intel font-medium bg-gray-100 text-gray-600 border border-gray-200">
				<span class="w-1.5 h-1.5 rounded-full bg-gray-400"></span>
				Belum terhubung
			</span>
		{/if}
	</div>

	<!-- Account Metadata -->
	<div class="text-xs sm:text-sm font-intel text-[#4B5563]">
		{#if isConnected}
			{integrationState.accountEmail || 'Akun Google'} · Kalender: {integrationState.calendarId || 'primary'} · Sinkronisasi terakhir {integrationState.lastSyncedAt}
		{:else}
			Hubungkan akun Google Anda untuk menyinkronkan Google Calendar secara dua arah dari dashboard & WhatsApp.
		{/if}
	</div>

	<!-- 3 Columns Services Grid -->
	<div class="grid grid-cols-1 md:grid-cols-3 gap-4">
		<!-- Box 1: Google Calendar -->
		<div class="p-4 rounded-xl border border-[#E5E7EB] bg-white space-y-3">
			<div class="flex items-center justify-between">
				<span class="inline-flex h-5 px-2 items-center rounded-full text-[11px] font-medium {integrationState.calendarEnabled ? 'bg-[#E8F9E6] text-[#0E6B2B]' : 'bg-gray-100 text-[#6B7280]'}">
					{integrationState.calendarEnabled ? 'Aktif' : 'Nonaktif'}
				</span>
				<div class="text-xs font-intel font-medium text-[#111111]">Google Calendar</div>
			</div>
			<p class="text-xs font-inter text-[#4B5563] leading-relaxed">
				Baca dan kelola acara pada kalender usaha ({businessName}).
			</p>
			<p class="text-[11px] font-inter text-[#6B7280] pt-2 border-t border-[#F3F4F6] leading-relaxed">
				Kalender target: {integrationState.calendarId || 'primary'}. Dibatasi untuk jadwal dan deteksi bentrok.
			</p>
		</div>

		<!-- Box 2: Google Drive -->
		<div class="p-4 rounded-xl border border-[#E5E7EB] bg-white space-y-3">
			<div class="flex items-center justify-between">
				<span class="inline-flex h-5 px-2 items-center rounded-full text-[11px] font-medium {integrationState.driveEnabled ? 'bg-[#E8F9E6] text-[#0E6B2B]' : 'bg-gray-100 text-[#6B7280]'}">
					{integrationState.driveEnabled ? 'Aktif' : 'Nonaktif'}
				</span>
				<div class="text-xs font-intel font-medium text-[#111111]">Google Drive</div>
			</div>
			<p class="text-xs font-inter text-[#4B5563] leading-relaxed">
				Buat dan akses hanya file yang dibuat melalui Meseid.
			</p>
			<p class="text-[11px] font-inter text-[#6B7280] pt-2 border-t border-[#F3F4F6] leading-relaxed">
				Folder: Meseid / {businessName}. Tidak meminta akses ke seluruh isi Drive.
			</p>
		</div>

		<!-- Box 3: Gmail (opsional) -->
		<div class="p-4 rounded-xl border border-[#E5E7EB] bg-white space-y-3">
			<div class="flex items-center justify-between">
				<span class="inline-flex h-5 px-2 items-center rounded-full text-[11px] font-medium {integrationState.gmailEnabled ? 'bg-[#E8F9E6] text-[#0E6B2B]' : 'bg-gray-100 text-[#6B7280]'}">
					{integrationState.gmailEnabled ? 'Aktif' : 'Nonaktif'}
				</span>
				<div class="text-xs font-intel font-medium text-[#111111]">Gmail (opsional)</div>
			</div>
			<p class="text-xs font-inter text-[#4B5563] leading-relaxed">
				Kirim laporan dari akun Google atas permintaan Anda.
			</p>
			<p class="text-[11px] font-inter text-[#6B7280] pt-2 border-t border-[#F3F4F6] leading-relaxed">
				Tidak membaca inbox. Calendar tetap dapat digunakan terpisah.
			</p>
		</div>
	</div>

	<!-- Action Buttons -->
	<div class="flex flex-wrap items-center gap-3">
		{#if isConnected}
			<button
				type="button"
				onclick={onManagePermissions || handleConnect}
				class="px-4 py-2 text-xs sm:text-sm font-intel font-medium text-[#111111] bg-white border border-[#111111] rounded-xl hover:bg-[#F3F4F6] transition-colors cursor-pointer"
			>
				Kelola Izin Google
			</button>
			<button
				type="button"
				onclick={onRevokeAccess}
				class="px-4 py-2 text-xs sm:text-sm font-intel font-medium text-red-600 bg-white border border-red-200 rounded-xl hover:bg-red-50 transition-colors cursor-pointer"
			>
				Cabut akses Google
			</button>
		{:else}
			<button
				type="button"
				onclick={handleConnect}
				class="px-4 py-2 text-xs sm:text-sm font-intel font-medium text-white bg-[#16A34A] hover:bg-[#15803D] rounded-xl transition-colors cursor-pointer"
			>
				Hubungkan Google Calendar
			</button>
		{/if}
	</div>
</div>
