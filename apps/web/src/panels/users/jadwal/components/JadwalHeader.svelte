<script lang="ts">
	import { getTzShortLabel } from '../jadwal-api.service';

	interface Props {
		businessName?: string;
		role?: string;
		dateText?: string;
		googleConnected?: boolean;
		ownerTimezone?: string;
		pendingCount?: number;
		showSettings?: boolean;
		onToggleSettings?: () => void;
	}

	let {
		businessName = 'Usaha Anda',
		role = 'Owner',
		dateText = '',
		googleConnected = false,
		ownerTimezone = 'Asia/Jakarta',
		pendingCount = 0,
		showSettings = false,
		onToggleSettings
	}: Props = $props();

	let tzLabel = $derived(getTzShortLabel(ownerTimezone));
</script>

<header class="w-full space-y-4">
	<div class="flex flex-wrap items-end justify-between gap-4">
		<div class="space-y-1">
			<h1 class="text-2xl sm:text-3xl font-intel font-normal text-[#111111] tracking-wide">
				Agenda &amp; Kalender Bisnis
			</h1>
			<p class="text-sm font-inter text-[#4B5563]">
				Kelola jadwal terkonfirmasi, permohonan reservasi pelanggan, dan sinkronisasi Google Calendar.
			</p>
		</div>

		<div class="flex flex-wrap items-center gap-2 text-xs">
			<span class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#E5E7EB] bg-white text-[#374151]">
				<span class="w-2 h-2 rounded-full {googleConnected ? 'bg-[#16A34A]' : 'bg-gray-400'}"></span>
				<span>Google Calendar · {googleConnected ? `Terhubung (${tzLabel})` : 'Belum Terhubung'}</span>
			</span>

			{#if pendingCount > 0}
				<span class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-amber-200 bg-amber-50 text-amber-800 font-medium">
					<span class="w-2 h-2 rounded-full bg-amber-500"></span>
					<span>{pendingCount} Menunggu</span>
				</span>
			{/if}

			{#if onToggleSettings}
				<button
					type="button"
					onclick={onToggleSettings}
					title={showSettings ? 'Tutup Pengaturan Sync & Pengingat' : 'Pengaturan Sync & Pengingat'}
					class="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border transition-colors cursor-pointer font-medium {showSettings
						? 'border-[#16A34A] bg-[#F0FDF4] text-[#15803D]'
						: 'border-[#D1D5DB] bg-white text-[#111111] hover:bg-[#F9FAFB]'}"
				>
					<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<circle cx="12" cy="12" r="3" />
						<path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
					</svg>
					<span>{showSettings ? 'Tutup' : 'Pengaturan'}</span>
				</button>
			{/if}
		</div>
	</div>

	<div class="w-full flex items-center py-1">
		<div class="relative w-full flex items-center">
			<div class="w-2.5 h-2.5 rounded-full border-2 border-[#1ED10E] bg-white shrink-0"></div>
			<div class="flex-1 h-[1.5px] bg-[#1ED10E]/60"></div>
			<div class="w-2.5 h-2.5 rounded-full border-2 border-[#1ED10E] bg-white shrink-0"></div>
		</div>
	</div>
</header>
