<script lang="ts">
	interface Props {
		businessName?: string;
		isDeleting?: boolean;
		errorMessage?: string;
		onConfirmErasure?: (confirmPhrase: string) => Promise<void> | void;
	}

	let {
		businessName = 'Bisnis Anda',
		isDeleting = false,
		errorMessage = '',
		onConfirmErasure
	}: Props = $props();

	let isModalOpen = $state(false);
	let confirmationInput = $state('');

	let targetConfirmationText = $derived(`HAPUS ${(businessName || 'BISNIS ANDA').trim().toUpperCase()}`);
	let isConfirmed = $derived(confirmationInput.trim() === targetConfirmationText);

	function openModal() {
		confirmationInput = '';
		isModalOpen = true;
	}

	function closeModal() {
		if (isDeleting) return;
		isModalOpen = false;
		confirmationInput = '';
	}

	async function handleExecute() {
		if (!isConfirmed || isDeleting) return;
		await onConfirmErasure?.(confirmationInput.trim());
	}
</script>

<div class="bg-[#FAF9F6] rounded-2xl border border-[#E5E5DF] p-5 sm:p-6 space-y-4">
	<h2 class="text-base sm:text-lg font-semibold text-[#1F2421]">
		Hapus data saya · UU PDP
	</h2>

	<div class="space-y-2">
		<h3 class="text-xs sm:text-sm font-semibold text-[#1F2421]">
			Tindakan sensitif — bukan tombol simpan.
		</h3>
		<p class="text-xs text-[#4B5563] leading-relaxed">
			Penghapusan menghilangkan akun login, profil usaha, riwayat chat, entri pengetahuan, jadwal, pembukuan, dokumen, serta memutus sesi bot WhatsApp/Telegram Anda secara permanen. Data yang sudah dihapus tidak dapat dipulihkan.
		</p>
		<p class="text-xs text-[#6B726D]">
			Salinan yang sudah diekspor ke Google Calendar, Google Drive, atau perangkat lokal Anda perlu dikelola terpisah. Catatan pembayaran gateway sistem diputus identitasnya (dianonimkan).
		</p>
	</div>

	<!-- Callout Warning -->
	<div class="bg-[#EEF5F0] border border-[#D1E0D3] rounded-xl p-3.5 text-xs text-[#166534] leading-relaxed">
		Sebelum melanjutkan: ekspor data yang masih dibutuhkan terlebih dahulu. Penghapusan memerlukan verifikasi Owner dan konfirmasi dengan mengetik "{targetConfirmationText}".
	</div>

	<!-- Action Button -->
	<div class="pt-1">
		<button
			type="button"
			onclick={openModal}
			class="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-red-200 bg-white text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
		>
			<svg class="w-4 h-4 shrink-0 text-red-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<polyline points="3 6 5 6 21 6" />
				<path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
				<line x1="10" y1="11" x2="10" y2="17" />
				<line x1="14" y1="11" x2="14" y2="17" />
			</svg>
			<span>Tinjau penghapusan data</span>
		</button>
	</div>

	<!-- Modal Konfirmasi Hapus Data UU PDP -->
	{#if isModalOpen}
		<div class="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
			<button
				type="button"
				class="fixed inset-0 w-full h-full cursor-default bg-transparent border-0"
				onclick={closeModal}
				aria-label="Tutup dialog"
			></button>

			<div
				class="relative z-10 bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-5"
				role="dialog"
				aria-modal="true"
			>
				<div class="flex items-start justify-between pb-2 border-b border-[#F3F3EE]">
					<div>
						<h3 class="text-base font-semibold text-red-600">
							Konfirmasi Pemusnahan Data (UU PDP)
						</h3>
						<p class="text-xs text-[#6B726D] mt-0.5">
							Prosedur ini menjalankan <code class="font-mono">delete_owner_data()</code> dan memutus seluruh sesi kanal aktif.
						</p>
					</div>
					<button
						type="button"
						onclick={closeModal}
						disabled={isDeleting}
						class="text-gray-400 hover:text-gray-600 text-lg leading-none cursor-pointer disabled:opacity-50"
					>
						&times;
					</button>
				</div>

				<div class="space-y-3 text-xs text-[#4B5563] leading-relaxed">
					<p>
						Untuk melanjutkan penghapusan akun <strong>{businessName}</strong> secara permanen, ketik teks konfirmasi berikut:
					</p>
					<div class="p-2.5 bg-gray-100 rounded-lg font-mono text-center font-bold text-[#1F2421] select-all">
						{targetConfirmationText}
					</div>
					<input
						type="text"
						bind:value={confirmationInput}
						disabled={isDeleting}
						placeholder="Ketik teks di atas di sini..."
						class="w-full px-3.5 py-2 text-xs font-mono bg-white border border-[#D1D5DB] rounded-lg text-[#1F2421] focus:outline-none focus:ring-1 focus:ring-red-500 disabled:bg-gray-50"
					/>
					{#if errorMessage}
						<p class="text-xs text-red-600 font-medium">{errorMessage}</p>
					{/if}
				</div>

				<div class="flex items-center justify-end gap-3 pt-3 border-t border-[#F3F3EE]">
					<button
						type="button"
						onclick={closeModal}
						disabled={isDeleting}
						class="px-4 py-2 text-xs font-medium rounded-lg border border-[#D1D5DB] bg-white text-[#4B5563] hover:bg-gray-50 cursor-pointer disabled:opacity-50"
					>
						Batal
					</button>
					<button
						type="button"
						onclick={handleExecute}
						disabled={!isConfirmed || isDeleting}
						class="px-4 py-2 text-xs font-medium rounded-lg text-white bg-red-600 hover:bg-red-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
					>
						{isDeleting ? 'Menghapus Data...' : 'Hapus Data Permanen'}
					</button>
				</div>
			</div>
		</div>
	{/if}
</div>
