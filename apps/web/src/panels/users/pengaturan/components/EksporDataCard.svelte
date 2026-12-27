<script lang="ts">
	import type { ExportRequestStatus } from '../pengaturan.types';

	interface Props {
		onRequestExport?: () => Promise<string | void>;
	}

	let { onRequestExport }: Props = $props();

	let exportStatus = $state<ExportRequestStatus>('not_requested');
	let exportedFileName = $state('');
	let errorMessage = $state('');

	async function handleRequest() {
		if (exportStatus === 'processing') return;
		exportStatus = 'processing';
		errorMessage = '';
		try {
			const filename = await onRequestExport?.();
			exportedFileName = typeof filename === 'string' ? filename : '';
			exportStatus = 'ready';
		} catch (err: any) {
			errorMessage = err?.message || 'Gagal menyiapkan berkas ekspor data.';
			exportStatus = 'error';
		}
	}
</script>

<div class="bg-[#FAF9F6] rounded-2xl border border-[#E5E5DF] p-5 sm:p-6 space-y-4">
	<h2 class="text-base sm:text-lg font-semibold text-[#1F2421]">
		Minta ekspor data
	</h2>

	<p class="text-xs sm:text-sm text-[#4B5563] leading-relaxed">
		Unduh salinan profil usaha, pengaturan bot, Knowledge Base, riwayat percakapan, jadwal, pembukuan, dan riwayat dokumen yang tersimpan pada akun Anda (.zip).
	</p>

	<!-- Callout Status -->
	<div
		class={`border rounded-xl p-3.5 text-xs leading-relaxed ${
			exportStatus === 'error'
				? 'bg-red-50 border-red-200 text-red-700'
				: 'bg-[#EEF5F0] border-[#D1E0D3] text-[#166534]'
		}`}
	>
		{#if exportStatus === 'not_requested'}
			Permintaan belum dibuat. Klik tombol di bawah untuk mengemas dan mengunduh arsip data akun Anda secara langsung (khusus Owner terverifikasi).
		{:else if exportStatus === 'processing'}
			Sedang mengemas salinan data dan berkas usaha Anda dari akun Meseid...
		{:else if exportStatus === 'error'}
			{errorMessage}
		{:else}
			<span class="inline-flex items-center gap-1.5">
				<svg class="w-4 h-4 shrink-0 text-[#16A34A]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
					<polyline points="22 4 12 14.01 9 11.01" />
				</svg>
				<span>Berkas arsip <strong>{exportedFileName || 'ekspor-meseid.zip'}</strong> berhasil dibuat dan diunduh ke perangkat Anda.</span>
			</span>
		{/if}
	</div>

	<!-- Action Row -->
	<div class="flex flex-wrap items-center gap-3 pt-1">
		<button
			type="button"
			disabled={exportStatus === 'processing'}
			onclick={handleRequest}
			class="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-[#D1D5DB] bg-white text-[#1F2421] hover:bg-gray-50 transition-colors cursor-pointer disabled:opacity-60"
		>
			{#if exportStatus === 'processing'}
				<svg class="w-4 h-4 shrink-0 animate-spin text-[#1D5E37]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<path d="M21 12a9 9 0 1 1-6.219-8.56" />
				</svg>
				<span>Menyiapkan (.zip)...</span>
			{:else if exportStatus === 'ready'}
				<svg class="w-4 h-4 shrink-0 text-[#1D5E37]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
					<polyline points="7 10 12 15 17 10" />
					<line x1="12" y1="15" x2="12" y2="3" />
				</svg>
				<span>Unduh ulang salinan (.zip)</span>
			{:else}
				<svg class="w-4 h-4 shrink-0 text-[#1D5E37]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
					<polyline points="7 10 12 15 17 10" />
					<line x1="12" y1="15" x2="12" y2="3" />
				</svg>
				<span>Minta &amp; unduh ekspor data</span>
			{/if}
		</button>
		<span class="text-xs text-[#6B726D]">
			Ekspor tidak menghapus data atau menghentikan bot.
		</span>
	</div>
</div>
