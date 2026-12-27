<script lang="ts">
	interface Props {
		dismissing?: boolean;
		onStart: () => void;
		onDismiss: () => void;
	}

	let { dismissing = false, onStart, onDismiss }: Props = $props();
</script>

<section
	aria-label="Penawaran Onboarding Pertama Kali"
	class="w-full rounded-2xl border border-[#1D5E37]/40 bg-gradient-to-r from-emerald-50/70 via-white to-white p-4 sm:p-5 shadow-2xs"
>
	<div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
		<div class="space-y-1.5 min-w-0">
			<div class="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-emerald-100/90 text-[#1D5E37] text-[11px] font-inter font-medium">
				<span class="w-1.5 h-1.5 rounded-full bg-[#1D5E37]"></span>
				<span>Pendaftaran Gmail Pertama Kali</span>
			</div>
			<h2 class="text-base sm:text-lg font-inter font-medium text-[#1F2421]">
				Siap atur Meseid untuk bisnis Anda?
			</h2>
			<p class="text-xs sm:text-sm font-inter text-[#4B5563] max-w-2xl leading-relaxed">
				Anda dapat langsung menjelajahi dashboard, atau ikuti panduan onboarding singkat untuk menghubungkan bot dan menyiapkan informasi bisnis. Pilihan ini hanya muncul sekali saat pendaftaran awal.
			</p>
		</div>

		<div class="flex flex-wrap items-center gap-2.5 shrink-0">
			<button
				type="button"
				disabled={dismissing}
				onclick={onDismiss}
				class="px-3.5 py-2 text-xs font-inter font-medium text-[#4B5563] bg-white border border-[#E5E5DF] rounded-xl hover:bg-[#FAF9F6] transition-colors cursor-pointer disabled:opacity-50"
			>
				{dismissing ? 'Menyimpan...' : 'Lewati'}
			</button>
			<button
				type="button"
				disabled={dismissing}
				onclick={onStart}
				class="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-inter font-medium text-white bg-[#1D5E37] rounded-xl hover:bg-[#164A2B] transition-colors cursor-pointer disabled:opacity-50"
			>
				<span>Mulai Onboarding</span>
				<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<line x1="5" y1="12" x2="19" y2="12" />
					<polyline points="12 5 19 12 12 19" />
				</svg>
			</button>
		</div>
	</div>
</section>
