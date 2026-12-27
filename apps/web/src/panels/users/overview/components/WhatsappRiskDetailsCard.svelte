<script lang="ts">
	interface Props {
		onClose: () => void;
	}

	let { onClose }: Props = $props();
</script>

<div
	class="w-full my-3 rounded-2xl border border-red-200 bg-red-50/70 p-4 sm:p-5 text-xs sm:text-[13px] text-[#1F2421] leading-relaxed space-y-3 font-inter animate-in fade-in duration-200"
>
	<div class="flex items-center justify-between pb-1.5 border-b border-red-200/60">
		<div class="flex items-center gap-1.5 font-semibold text-[#DC2626]">
			<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
				<line x1="12" y1="9" x2="12" y2="13" />
				<line x1="12" y1="17" x2="12.01" y2="17" />
			</svg>
			<span>Risiko Integrasi Tidak Resmi</span>
		</div>
		<button
			type="button"
			onclick={onClose}
			class="inline-flex items-center gap-1 text-[11px] text-neutral-500 hover:text-neutral-800 cursor-pointer font-medium"
			aria-label="Tutup rincian risiko"
		>
			<span>Tutup</span>
			<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<line x1="18" y1="6" x2="6" y2="18" />
				<line x1="6" y1="6" x2="18" y2="18" />
			</svg>
		</button>
	</div>

	<p class="text-neutral-700">
		Meseid terhubung ke WhatsApp melalui integrasi tidak resmi. Harap perhatikan ketentuan berikut:
	</p>

	<div class="space-y-2 text-neutral-700">
		<p><strong class="text-neutral-900 font-medium">Akun Khusus Bot:</strong> Gunakan nomor bisnis terpisah untuk mencegah gangguan atau pemblokiran pada nomor pribadi Anda.</p>
		<p><strong class="text-neutral-900 font-medium">Kebijakan Anti-Spam:</strong> Dilarang menggunakan bot untuk mengirim pesan siaran (<em>broadcast</em>) massal tanpa izin atau <em>spam</em>. Gunakan bot hanya untuk membalas pelanggan yang memulai percakapan terlebih dahulu.</p>
	</div>

	<div class="p-2.5 rounded-xl bg-white border border-red-200/60 text-neutral-800 text-[12px] flex items-start gap-2 shadow-2xs">
		<span class="font-bold text-neutral-600">[Catatan]</span>
		<p><strong class="text-neutral-900 font-medium">Alternatif Resmi:</strong> Bot Telegram beroperasi melalui layanan resmi Telegram sehingga bebas dari kendala koneksi pihak ketiga.</p>
	</div>
</div>
