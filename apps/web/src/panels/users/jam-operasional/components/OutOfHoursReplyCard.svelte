<script lang="ts">
	import type { OutOfHoursConfig } from '../jam-operasional.types';

	interface Props {
		config?: OutOfHoursConfig;
		botName?: string;
		onSave?: () => Promise<void> | void;
	}

	let {
		config = $bindable({
			isEnabled: true,
			message: ''
		}),
		botName = 'Rini',
		onSave
	}: Props = $props();

	let isSaving = $state(false);
	let isSaved = $state(false);

	function toggleEnabled() {
		config.isEnabled = !config.isEnabled;
	}

	async function handleSave() {
		if (isSaving) return;
		isSaving = true;
		try {
			if (onSave) await onSave();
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
	<!-- Card Title -->
	<h2 class="text-base sm:text-lg font-inter font-medium text-[#1F2421]">
		Balasan di luar jam buka
	</h2>

	<!-- Toggle Switch Box -->
	<div class="p-3.5 rounded-xl border border-[#E5E5DF] flex items-center gap-3 bg-white">
		<button
			type="button"
			aria-label="Toggle Balasan Luar Jam"
			onclick={toggleEnabled}
			class="relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full transition-colors duration-200 ease-in-out {config.isEnabled ? 'bg-[#1D5E37]' : 'bg-[#D1D5DB]'}"
		>
			<span
				class="pointer-events-none inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out mt-[3px] {config.isEnabled ? 'translate-x-4.5 ml-0' : 'translate-x-1'}"
			></span>
		</button>
		<div>
			<div class="text-xs sm:text-sm font-inter font-medium text-[#1F2421]">
				Balasan luar jam · {config.isEnabled ? 'Aktif' : 'Nonaktif'}
			</div>
			<div class="text-[11px] font-inter {config.isEnabled ? 'text-[#1D5E37]' : 'text-[#6B726D]'}">
				{config.isEnabled ? 'Pesan otomatis dikirim saat toko tutup' : 'Bot tidak membalas otomatis saat tutup'}
			</div>
		</div>
	</div>

	<!-- Automatic Message Textarea -->
	<div class="space-y-1.5">
		<label for="out-of-hours-textarea" class="block text-xs font-inter font-medium text-[#1F2421]">
			Pesan otomatis
		</label>
		<textarea
			id="out-of-hours-textarea"
			rows="4"
			bind:value={config.message}
			placeholder="Tulis pesan otomatis di luar jam operasional..."
			class="w-full px-3.5 py-2.5 bg-white border border-[#E5E5DF] rounded-xl text-xs sm:text-sm font-inter text-[#1F2421] focus:outline-none focus:ring-1 focus:ring-[#1D5E37]"
		></textarea>
	</div>

	<!-- Submit Button & Feedback -->
	<div class="flex items-center gap-3">
		<button
			type="button"
			disabled={isSaving}
			onclick={handleSave}
			class="px-5 py-2.5 text-xs sm:text-sm font-inter font-medium text-white bg-[#1D5E37] hover:bg-[#164A2B] disabled:opacity-50 transition-colors rounded-xl cursor-pointer shadow-xs"
		>
			{isSaving ? 'Menyimpan...' : 'Simpan balasan'}
		</button>
		{#if isSaved}
			<span class="text-xs font-inter text-[#1D5E37] animate-pulse">
				✓ Pesan balasan tersimpan
			</span>
		{/if}
	</div>

	<!-- Live Preview Section -->
	<div class="space-y-2 pt-2 border-t border-[#F3F3EE]">
		<div class="text-xs font-inter font-medium text-[#1F2421]">
			Pratinjau Balasan Toko
		</div>
		<div class="bg-[#EAEFE9] border border-[#D1E0D3] rounded-2xl p-4 space-y-1 shadow-xs">
			<div class="text-[11px] font-inter font-semibold text-[#1D5E37]">
				{botName} · Admin Toko
			</div>
			<p class="text-xs sm:text-sm font-inter text-[#1F2421] leading-relaxed whitespace-pre-wrap">
				{config.message || 'Belum ada pesan balasan yang ditentukan.'}
			</p>
		</div>
	</div>
</div>
