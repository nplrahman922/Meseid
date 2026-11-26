<script lang="ts">
	import { onMount } from 'svelte';
	import type { ModerationMode } from '../kanal.types';
	import { fetchModerationSettings, updateModerationSettings } from '../moderation.service';

	let bannedWords = $state<string[]>([]);
	let groupModerationEnabled = $state(true);
	let groupModerationMode = $state<ModerationMode>('smart_ai');
	let groupModerationInstructions = $state('');
	let newWordInput = $state('');
	let isLoading = $state(true);
	let isSaving = $state(false);
	let statusMessage = $state<string | null>(null);
	let isError = $state(false);

	onMount(async () => {
		isLoading = true;
		const res = await fetchModerationSettings();
		if (res.success) {
			bannedWords = res.bannedWords || [];
			groupModerationEnabled = res.groupModerationEnabled !== false;
			groupModerationMode = res.groupModerationMode === 'strict' ? 'strict' : 'smart_ai';
			groupModerationInstructions = res.groupModerationInstructions || '';
		} else {
			statusMessage = res.error || 'Gagal memuat pengaturan kata terlarang.';
			isError = true;
		}
		isLoading = false;
	});

	function addWord() {
		const trimmed = newWordInput.trim().toLowerCase();
		if (!trimmed) return;

		if (!bannedWords.includes(trimmed)) {
			bannedWords = [...bannedWords, trimmed];
		}
		newWordInput = '';
	}

	function handleKeyDown(event: KeyboardEvent) {
		if (event.key === 'Enter') {
			event.preventDefault();
			addWord();
		}
	}

	function removeWord(wordToRemove: string) {
		bannedWords = bannedWords.filter((w) => w !== wordToRemove);
	}

	async function handleSave() {
		isSaving = true;
		statusMessage = null;
		isError = false;

		const res = await updateModerationSettings(
			bannedWords,
			groupModerationEnabled,
			groupModerationMode,
			groupModerationInstructions
		);
		if (res.success) {
			statusMessage = 'Pengaturan kata terlarang berhasil disimpan.';
			isError = false;
			setTimeout(() => {
				if (statusMessage === 'Pengaturan kata terlarang berhasil disimpan.') {
					statusMessage = null;
				}
			}, 3500);
		} else {
			statusMessage = res.error || 'Gagal menyimpan pengaturan.';
			isError = true;
		}
		isSaving = false;
	}
</script>

<div class="bg-white rounded-xl border border-gray-200 shadow-sm p-6 space-y-6">
	<!-- Header Section -->
	<div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-gray-100">
		<div class="flex items-center gap-3">
			<div class="w-10 h-10 rounded-lg bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600 shrink-0">
				<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
				</svg>
			</div>
			<div>
				<h3 class="text-base font-bold text-gray-900 flex items-center gap-2">
					Moderasi &amp; Filter Kata di Grup
					<span class="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
						Aktif
					</span>
				</h3>
				<p class="text-xs text-gray-500 mt-0.5">
					Saring pesan SARA, kata kasar, promosi judi/spam, dan kata-kata terlarang pilihan Anda di grup dan saluran komunikasi.
				</p>
			</div>
		</div>

		<!-- Toggle Moderasi Grup -->
		<label class="flex items-center gap-2 cursor-pointer select-none text-xs font-medium text-gray-700 self-start sm:self-auto">
			<span>Moderasi Otomatis Grup</span>
			<input
				type="checkbox"
				class="w-4 h-4 text-emerald-600 rounded border-gray-300 focus:ring-emerald-500 cursor-pointer"
				bind:checked={groupModerationEnabled}
			/>
		</label>
	</div>

	<!-- Kategori Terproteksi Bawaan Sistem -->
	<div class="bg-gray-50/70 rounded-lg p-3.5 border border-gray-100 text-xs text-gray-600 space-y-2">
		<span class="font-semibold text-gray-700 block">Kategori Terproteksi Otomatis:</span>
		<div class="flex flex-wrap gap-2">
			<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white border border-gray-200 text-gray-700 font-medium shadow-2xs">
				<span class="text-rose-500">●</span> SARA & Ujaran Kebencian
			</span>
			<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white border border-gray-200 text-gray-700 font-medium shadow-2xs">
				<span class="text-amber-500">●</span> Perkataan Kasar / Vulgar
			</span>
			<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white border border-gray-200 text-gray-700 font-medium shadow-2xs">
				<span class="text-purple-500">●</span> Spam Judi Online & Pinjol
			</span>
			<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white border border-gray-200 text-gray-700 font-medium shadow-2xs">
				<span class="text-sky-500">●</span> Deteksi Kata Samaran (angka, simbol, atau spasi)
			</span>
		</div>
	</div>

	<!-- Pilihan Mode AI Verifier -->
	<div class="space-y-2.5">
		<span class="text-xs font-bold text-gray-800 block">Mode Penyaringan Moderasi</span>
		<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
			<label
				class="flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-colors {groupModerationMode === 'smart_ai'
					? 'border-emerald-500 bg-emerald-50/40'
					: 'border-gray-200 hover:bg-gray-50'}"
			>
				<input
					type="radio"
					name="group_moderation_mode"
					value="smart_ai"
					bind:group={groupModerationMode}
					disabled={isLoading || isSaving}
					class="mt-0.5 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
				/>
				<div class="text-xs">
					<div class="font-semibold text-gray-900">Cerdas Sesuai Konteks</div>
					<div class="text-[11px] text-gray-500 mt-0.5">
						Kata sensitif diperiksa sesuai konteks kalimat agar obrolan wajar tidak salah ditegur.
					</div>
				</div>
			</label>

			<label
				class="flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-colors {groupModerationMode === 'strict'
					? 'border-rose-500 bg-rose-50/40'
					: 'border-gray-200 hover:bg-gray-50'}"
			>
				<input
					type="radio"
					name="group_moderation_mode"
					value="strict"
					bind:group={groupModerationMode}
					disabled={isLoading || isSaving}
					class="mt-0.5 text-rose-600 focus:ring-rose-500 cursor-pointer"
				/>
				<div class="text-xs">
					<div class="font-semibold text-gray-900">Ketat (Blokir Langsung)</div>
					<div class="text-[11px] text-gray-500 mt-0.5">
						Setiap kata terlarang yang cocok langsung ditindak otomatis tanpa pengecualian.
					</div>
				</div>
			</label>
		</div>
	</div>

	<!-- Instruksi Khusus AI Moderasi -->
	<div class="space-y-1.5">
		<div class="flex items-center justify-between gap-2">
			<label for="moderation-instructions-input" class="text-xs font-bold text-gray-800">
				Instruksi Khusus Moderasi Bisnis (Opsional)
			</label>
			<span class="text-[11px] text-gray-400">
				{groupModerationInstructions.length}/1000 karakter
			</span>
		</div>
		<textarea
			id="moderation-instructions-input"
			rows="2"
			maxlength="1000"
			placeholder="Contoh: Izinkan kata 'anjing' atau 'kucing' jika sedang konsultasi hewan peliharaan di petshop, tapi tindak tegas jika dipakai memaki."
			bind:value={groupModerationInstructions}
			disabled={isLoading || isSaving}
			class="w-full text-xs px-3 py-2 rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-colors"
		></textarea>
	</div>

	<!-- Input Tambah Kata Terlarang Kustom -->
	<div class="space-y-3">
		<div class="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2">
			<label for="banned-word-input" class="text-xs font-bold text-gray-800">
				Daftar Kata Terlarang ({bannedWords.length})
			</label>
			<span class="text-[11px] text-gray-400">
				Ketik kata lalu tekan Enter atau klik Tambah
			</span>
		</div>

		<div class="flex gap-2">
			<input
				id="banned-word-input"
				type="text"
				placeholder="Contoh: tokosebelah, warungtetangga, kata_rahasia..."
				class="flex-1 text-xs px-3 py-2 rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-rose-500 focus:border-rose-500 transition-colors"
				bind:value={newWordInput}
				onkeydown={handleKeyDown}
				disabled={isLoading || isSaving}
			/>
			<button
				type="button"
				class="px-4 py-2 bg-gray-900 hover:bg-gray-800 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50"
				onclick={addWord}
				disabled={!newWordInput.trim() || isLoading || isSaving}
			>
				+ Tambah
			</button>
		</div>

		<!-- Tag Chips Display -->
		<div class="min-h-[50px] p-3 rounded-lg border border-dashed border-gray-200 bg-gray-50/50 flex flex-wrap gap-2 items-center">
			{#if isLoading}
				<span class="text-xs text-gray-400 italic">Memuat konfigurasi kata terlarang...</span>
			{:else if bannedWords.length === 0}
				<span class="text-xs text-gray-400 italic">
					Belum ada kata terlarang kustom. Ketik kata di atas untuk menambahkan.
				</span>
			{:else}
				{#each bannedWords as word}
					<span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-rose-50 text-rose-800 border border-rose-200 shadow-2xs group hover:bg-rose-100 transition-colors">
						<span>{word}</span>
						<button
							type="button"
							class="w-4 h-4 rounded-full flex items-center justify-center text-rose-500 hover:text-rose-800 hover:bg-rose-200/80 transition-colors text-xs font-bold cursor-pointer"
							onclick={() => removeWord(word)}
							title="Hapus kata ini"
						>
							×
						</button>
					</span>
				{/each}
			{/if}
		</div>
	</div>

	<!-- Action Footer -->
	<div class="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-gray-100">
		<div>
			{#if statusMessage}
				<p class="inline-flex items-center gap-1.5 text-xs font-medium {isError ? 'text-rose-600' : 'text-emerald-600'}">
					{#if isError}
						<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
							<circle cx="12" cy="12" r="10" />
							<line x1="15" y1="9" x2="9" y2="15" />
							<line x1="9" y1="9" x2="15" y2="15" />
						</svg>
					{:else}
						<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
							<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
							<polyline points="22 4 12 14.01 9 11.01" />
						</svg>
					{/if}
					<span>{statusMessage}</span>
				</p>
			{/if}
		</div>

		<button
			type="button"
			class="w-full sm:w-auto px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg transition-colors shadow-xs cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
			onclick={handleSave}
			disabled={isLoading || isSaving}
		>
			{#if isSaving}
				<span>Menyimpan...</span>
			{:else}
				<span>Simpan Pengaturan Sensor</span>
			{/if}
		</button>
	</div>
</div>
