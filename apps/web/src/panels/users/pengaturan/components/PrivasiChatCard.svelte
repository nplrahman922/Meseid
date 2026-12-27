<script lang="ts">
	interface Props {
		onOpenPolicy?: () => void;
	}

	let { onOpenPolicy }: Props = $props();
</script>

<div class="bg-[#FAF9F6] rounded-2xl border border-[#E5E5DF] p-5 sm:p-6 space-y-4">
	<h2 class="text-base sm:text-lg font-semibold text-[#1F2421]">
		Privasi percakapan
	</h2>

	<div class="space-y-2">
		<h3 class="text-lg sm:text-xl font-inter font-normal text-[#1F2421] tabular-nums tracking-wide">
			Chat Anda tetap milik Anda.
		</h3>
		<p class="text-xs sm:text-sm text-[#4B5563] leading-relaxed font-sans">
			Admin tidak dapat membaca chat Anda. Admin hanya melihat status koneksi, penggunaan layanan, dan langganan untuk membantu operasional.
		</p>
		<p class="text-xs text-[#6B726D]">
			Pernyataan privasi produk Meseid · Tinjau Kebijakan Privasi untuk penjelasan pemrosesan, penyimpanan, dan hak data Anda.
		</p>
	</div>

	<div class="pt-1">
		<button
			type="button"
			onclick={onOpenPolicy}
			class="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-[#D1D5DB] bg-white text-[#1F2421] hover:bg-gray-50 transition-colors cursor-pointer"
		>
			<svg class="w-4 h-4 shrink-0 text-[#1D5E37]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
				<polyline points="9 12 11 14 15 10" />
			</svg>
			<span>Baca Kebijakan Privasi</span>
		</button>
	</div>
</div>
