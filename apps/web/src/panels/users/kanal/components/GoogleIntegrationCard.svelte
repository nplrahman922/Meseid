<script lang="ts">
	import type { GoogleIntegrationState } from '../kanal.types';

	interface Props {
		integrationState?: GoogleIntegrationState;
		businessName?: string;
		onConnect?: () => void;
		onConnectDrive?: () => void;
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
			driveEnabled: false
		}),
		businessName = 'Usaha Anda',
		onConnect,
		onConnectDrive,
		onManagePermissions,
		onRevokeAccess
	}: Props = $props();

	let isConnected = $derived(integrationState.status === 'connected');

	function handleConnect() {
		if (onConnect) {
			onConnect();
		} else {
			window.location.href = '/api/auth/google?features=calendar,drive&returnUrl=/dashboard?tab=kanal';
		}
	}

	function handleConnectDrive() {
		if (onConnectDrive) {
			onConnectDrive();
		} else {
			window.location.href = '/api/auth/google?features=calendar,drive&returnUrl=/dashboard?tab=kanal';
		}
	}
</script>

<div class="bg-[#FAF9F6] rounded-2xl border border-[#E5E5DF] p-5 sm:p-6 space-y-5 shadow-xs">
	<div class="flex flex-wrap items-center justify-between gap-2">
		<div>
			<h2 class="text-base sm:text-lg font-inter font-medium text-[#1F2421]">
				Google - Izin seperlunya
			</h2>
			<p class="text-xs text-[#6B726D] mt-0.5">
				Kelola koneksi akun Google Anda secara terpusat. Pengaturan sinkronisasi jadwal dilakukan di menu Jadwal, sedangkan folder &amp; spreadsheet pembukuan dikelola di menu Dokumen.
			</p>
		</div>
		{#if isConnected}
			<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-inter font-medium bg-[#EAEFE9] text-[#1D5E37] border border-[#D1E0D3] shrink-0">
				<span class="w-1.5 h-1.5 rounded-full bg-[#1D5E37]"></span>
				Google terhubung
			</span>
		{:else}
			<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-inter font-medium bg-gray-100 text-gray-600 border border-gray-200 shrink-0">
				<span class="w-1.5 h-1.5 rounded-full bg-gray-400"></span>
				Belum terhubung
			</span>
		{/if}
	</div>

	<div class="text-xs sm:text-sm font-inter text-[#4B5563]">
		{#if isConnected}
			Akun aktif: <span class="font-medium text-[#1F2421]">{integrationState.accountEmail || 'Akun Google'}</span> · Sinkronisasi terakhir {integrationState.lastSyncedAt}
		{:else}
			Hubungkan akun Google Anda untuk mengaktifkan izin Google Calendar dan Google Drive secara terpisah sesuai kebutuhan.
		{/if}
	</div>

	<div class="grid grid-cols-1 md:grid-cols-2 gap-4">
		<!-- Box 1: Google Calendar -->
		<div class="p-4 rounded-xl border border-[#E5E5DF] bg-white space-y-3">
			<div class="flex items-center justify-between">
				<span class="inline-flex h-5 px-2 items-center rounded-full text-[11px] font-medium {integrationState.calendarEnabled ? 'bg-[#EAEFE9] text-[#1D5E37]' : 'bg-gray-100 text-[#6B726D]'}">
					{integrationState.calendarEnabled ? 'Diizinkan' : 'Belum aktif'}
				</span>
				<div class="text-xs font-inter font-medium text-[#1F2421]">Google Calendar</div>
			</div>
			<p class="text-xs font-inter text-[#4B5563] leading-relaxed">
				Baca dan kelola acara pada kalender usaha ({businessName}).
			</p>
			<p class="text-[11px] font-inter text-[#6B726D] pt-2 border-t border-[#F3F3EE] leading-relaxed">
				Saklar pemilihan kalender dan sinkronisasi tersedia di menu <strong>Jadwal</strong>.
			</p>
		</div>

		<!-- Box 2: Google Drive -->
		<div class="p-4 rounded-xl border border-[#E5E5DF] bg-white space-y-3">
			<div class="flex items-center justify-between">
				<span class="inline-flex h-5 px-2 items-center rounded-full text-[11px] font-medium {integrationState.driveEnabled ? 'bg-[#EAEFE9] text-[#1D5E37]' : 'bg-gray-100 text-[#6B726D]'}">
					{integrationState.driveEnabled ? 'Diizinkan' : 'Belum aktif'}
				</span>
				<div class="text-xs font-inter font-medium text-[#1F2421]">Google Drive &amp; Sheets</div>
			</div>
			<p class="text-xs font-inter text-[#4B5563] leading-relaxed">
				Buat dan kelola folder <span class="font-medium text-[#1F2421]">Meseid / {businessName}</span> tanpa mengakses file pribadi lainnya.
			</p>
			<div class="pt-2 border-t border-[#F3F3EE]">
				{#if integrationState.driveEnabled}
					<p class="text-[11px] font-inter text-[#6B726D] leading-relaxed">
						Penyiapan folder, tautan spreadsheet, dan sinkronisasi tersedia di menu <strong>Dokumen</strong>.
					</p>
				{:else}
					<button
						type="button"
						onclick={handleConnectDrive}
						class="px-3 py-1.5 text-[11px] font-medium text-[#1D5E37] bg-[#EAEFE9] border border-[#D1E0D3] rounded-lg hover:bg-[#D1E0D3] cursor-pointer"
					>
						Aktifkan Izin Drive
					</button>
				{/if}
			</div>
		</div>
	</div>

	<div class="flex flex-wrap items-center gap-3 pt-1">
		{#if isConnected}
			<button
				type="button"
				onclick={onManagePermissions || handleConnect}
				class="px-4 py-2 text-xs sm:text-sm font-inter font-medium text-[#1F2421] bg-white border border-[#DCDCD5] rounded-xl hover:bg-[#F3F3EE] transition-colors cursor-pointer"
			>
				Kelola Izin Google
			</button>
			<button
				type="button"
				onclick={onRevokeAccess}
				class="px-4 py-2 text-xs sm:text-sm font-inter font-medium text-red-600 bg-white border border-red-200 rounded-xl hover:bg-red-50 transition-colors cursor-pointer"
			>
				Cabut akses Google
			</button>
		{:else}
			<button
				type="button"
				onclick={handleConnect}
				class="px-4 py-2 text-xs sm:text-sm font-inter font-medium text-white bg-[#16A34A] hover:bg-[#1D5E37] rounded-xl transition-colors cursor-pointer"
			>
				Hubungkan Akun Google
			</button>
		{/if}
	</div>
</div>
