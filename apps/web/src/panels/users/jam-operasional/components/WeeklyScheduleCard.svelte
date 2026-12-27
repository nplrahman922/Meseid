<script lang="ts">
	import type { DaySchedule } from '../jam-operasional.types';

	interface Props {
		schedules?: DaySchedule[];
		is24Hours?: boolean;
		hasUnsavedChanges?: boolean;
		onDirty?: () => void;
		onSave?: () => Promise<void> | void;
	}

	let {
		schedules = $bindable([]),
		is24Hours = $bindable(true),
		hasUnsavedChanges = $bindable(false),
		onDirty,
		onSave
	}: Props = $props();

	let isSaving = $state(false);
	let isSaved = $state(false);

	function markDirty() {
		hasUnsavedChanges = true;
		onDirty?.();
	}

	function toggleDay(id: string) {
		if (is24Hours) return;
		schedules = schedules.map((s) => (s.id === id ? { ...s, isOpen: !s.isOpen } : s));
		markDirty();
	}

	async function toggle24Hours(autoSaveWhenOn = false) {
		is24Hours = !is24Hours;
		markDirty();
		if (autoSaveWhenOn && is24Hours && onSave) {
			await handleSave();
		}
	}

	async function handleSave() {
		if (isSaving) return;
		isSaving = true;
		try {
			if (onSave) await onSave();
			hasUnsavedChanges = false;
			isSaved = true;
			setTimeout(() => {
				isSaved = false;
			}, 2500);
		} finally {
			isSaving = false;
		}
	}
</script>

<div class="bg-[#FAF9F6] rounded-2xl border border-[#E5E5DF] p-5 sm:p-6 space-y-5 shadow-xs">
	<!-- Card Title & Status Badge -->
	<div class="flex items-center justify-between gap-2">
		<h2 class="text-base sm:text-lg font-inter font-medium text-[#1F2421]">
			Jadwal mingguan
		</h2>
		{#if is24Hours}
			<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-inter font-medium bg-emerald-50 text-[#1D5E37] border border-emerald-200">
				<svg class="w-3 h-3 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
					<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
				</svg>
				Buka 24 Jam Nonstop
			</span>
		{:else}
			<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-inter font-medium bg-gray-50 text-gray-700 border border-gray-200">
				Jadwal Khusus
			</span>
		{/if}
	</div>

	<!-- Relative Wrapper: 7 Days List with Blur Overlay when 24h is active -->
	<div class="relative rounded-2xl overflow-hidden">
		<!-- 7 Days List (Blurred & Disabled when is24Hours) -->
		<div class="space-y-3.5 transition-all duration-300 {is24Hours ? 'blur-[3px] opacity-35 select-none pointer-events-none grayscale-[30%]' : ''}">
			{#each schedules as item (item.id)}
				<div class="border border-[#E5E5DF] rounded-xl p-3.5 space-y-3 bg-white">
					<!-- Header Row: Switch & Status -->
					<div class="flex items-center gap-3">
						<button
							type="button"
							aria-label="Toggle hari {item.dayName}"
							disabled={is24Hours}
							onclick={() => toggleDay(item.id)}
							class="relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full transition-colors duration-200 ease-in-out {item.isOpen ? 'bg-[#1D5E37]' : 'bg-[#D1D5DB]'}"
						>
							<span
								class="pointer-events-none inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out mt-[3px] {item.isOpen ? 'translate-x-4.5 ml-0' : 'translate-x-1'}"
							></span>
						</button>
						<div>
							<div class="text-xs sm:text-sm font-inter font-medium text-[#1F2421]">
								{item.dayName} · {item.isOpen ? 'Buka' : 'Tutup'}
							</div>
							<div class="text-[11px] font-inter {item.isOpen ? 'text-[#1D5E37]' : 'text-[#6B726D]'}">
								{item.isOpen ? 'Aktif' : 'Nonaktif'}
							</div>
						</div>
					</div>

					<!-- Time Inputs Row or Closed Note -->
					{#if item.isOpen}
						<div class="flex items-center gap-3 pt-1">
							<input
								type="time"
								disabled={is24Hours}
								bind:value={item.openTime}
								oninput={markDirty}
								class="w-32 px-3 py-1.5 bg-white border border-[#E5E5DF] rounded-xl text-xs font-inter text-center text-[#1F2421] focus:outline-none focus:ring-1 focus:ring-[#1D5E37] disabled:bg-gray-100 disabled:text-gray-400"
							/>
							<span class="text-xs font-inter text-[#6B726D]">sampai</span>
							<input
								type="time"
								disabled={is24Hours}
								bind:value={item.closeTime}
								oninput={markDirty}
								class="w-32 px-3 py-1.5 bg-white border border-[#E5E5DF] rounded-xl text-xs font-inter text-center text-[#1F2421] focus:outline-none focus:ring-1 focus:ring-[#1D5E37] disabled:bg-gray-100 disabled:text-gray-400"
							/>
						</div>
					{:else}
						<p class="text-xs font-inter text-[#6B726D] pt-1">
							Tidak menerima layanan manusia pada hari {item.dayName}.
						</p>
					{/if}
				</div>
			{/each}
		</div>

		<!-- Lock Overlay Badge (Shown when is24Hours is true) -->
		{#if is24Hours}
			<div class="absolute inset-0 z-10 flex flex-col items-center justify-center p-6 text-center bg-white/40 backdrop-blur-[1px] rounded-2xl animate-in fade-in duration-200">
				<div class="w-12 h-12 rounded-2xl bg-white border border-[#E5E5DF] shadow-md flex items-center justify-center text-[#1D5E37] mb-3">
					<svg class="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
						<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
					</svg>
				</div>
				<h3 class="text-sm font-inter font-semibold text-[#1F2421] mb-1">
					Mode Buka 24 Jam Aktif
				</h3>
				<p class="text-xs font-inter text-[#6B726D] max-w-xs leading-relaxed mb-3">
					Jadwal mingguan tidak dibatasi. Bot AI asisten melayani pelanggan sepanjang waktu 24/7 tanpa pemotongan jam operasional.
				</p>
				<button
					type="button"
					onclick={() => toggle24Hours(false)}
					class="px-3.5 py-1.5 text-xs font-inter font-medium text-[#1D5E37] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl transition-colors cursor-pointer"
				>
					Buka Gembok & Atur Jam Khusus
				</button>
			</div>
		{/if}
	</div>

	<!-- Toggle Switch Mode 24 Jam -->
	<div class="flex items-center justify-between p-3.5 sm:p-4 bg-[#FAF9F6] rounded-xl border border-[#E5E5DF]">
		<div class="space-y-0.5 pr-3">
			<div class="text-xs sm:text-sm font-inter font-medium text-[#1F2421] flex items-center gap-1.5">
				<span>Buka 24 Jam Nonstop</span>
				{#if is24Hours}
					<span class="w-2 h-2 rounded-full bg-[#1D5E37]"></span>
				{/if}
			</div>
			<p class="text-[11px] font-inter text-[#6B726D] leading-normal">
				{#if is24Hours}
					Toko selalu aktif. Matikan switch ini jika ingin membatasi jam buka Senin-Minggu.
				{:else}
					Jadwal harian aktif. Nyalakan switch ini untuk membuka toko 24 jam nonstop.
				{/if}
			</p>
		</div>
		<button
			type="button"
			role="switch"
			aria-checked={is24Hours}
			aria-label="Toggle Buka 24 Jam Nonstop"
			onclick={() => toggle24Hours(true)}
			class="relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors duration-200 ease-in-out {is24Hours ? 'bg-[#1D5E37]' : 'bg-[#D1D5DB]'}"
		>
			<span
				class="pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out mt-1 {is24Hours ? 'translate-x-6' : 'translate-x-1'}"
			></span>
		</button>
	</div>

	{#if hasUnsavedChanges}
		<div class="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs font-inter text-amber-800">
			Perubahan jadwal belum disimpan. Klik <strong>Simpan jam usaha</strong> sebelum berpindah halaman.
		</div>
	{/if}

	<!-- Submit Button & Feedback -->
	<div class="flex items-center gap-3 pt-1">
		<button
			type="button"
			disabled={isSaving}
			onclick={handleSave}
			class="px-5 py-2.5 text-xs sm:text-sm font-inter font-medium text-white bg-[#1D5E37] hover:bg-[#164A2B] disabled:opacity-50 transition-colors rounded-xl cursor-pointer shadow-xs"
		>
			{isSaving ? 'Menyimpan...' : 'Simpan jam usaha'}
		</button>
		{#if isSaved}
			<span class="inline-flex items-center gap-1.5 text-xs font-inter text-[#1D5E37] animate-pulse">
				<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<polyline points="20 6 9 17 4 12" />
				</svg>
				<span>Jam usaha berhasil disimpan</span>
			</span>
		{/if}
	</div>
</div>
