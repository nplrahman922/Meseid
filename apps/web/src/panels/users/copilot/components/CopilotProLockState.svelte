<script lang="ts">
	import CopilotMascotAvatar from './CopilotMascotAvatar.svelte';

	interface Props {
		onUpgrade: () => void;
		onClose: () => void;
	}

	let { onUpgrade, onClose }: Props = $props();

	const benefits = [
		'Tambah, ubah, atau rapikan Knowledge Base cukup lewat obrolan biasa.',
		'Ubah gaya bahasa, sapaan, dan aturan khusus Persona Bot secara instan.',
		'Atur Jam Operasional dan tanggal libur tanpa berpindah halaman.',
		'Dilengkapi Kartu Pratinjau Before/After, tombol Undo, dan isolasi keamanan RLS.'
	];
</script>

<div class="flex-1 min-h-0 p-5 flex flex-col justify-center bg-[#F7FAF8] overflow-y-auto">
	<div class="bg-white border border-[#E5E7EB] rounded-2xl p-5 space-y-4 shadow-xs">
		<div class="flex flex-col items-center text-center gap-2.5">
			<CopilotMascotAvatar mood="sleepy" size="lg" />
			<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309] text-[11px] font-inter font-semibold">
				<svg class="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
					<path d="M7 11V7a5 5 0 0 1 10 0v4" />
				</svg>
				<span>Khusus Paket Pro</span>
			</span>
			<h3 class="text-base font-inter font-bold text-[#111111]">
				Asisten Copilot AI Terkunci
			</h3>
		</div>

		<p class="text-xs font-inter text-[#4B5563] leading-relaxed text-center">
			Fitur <strong>Asisten Copilot AI (Mesi)</strong> hanya tersedia untuk akun <strong>Paket Pro aktif</strong>. Upgrade langganan Anda untuk mengelola bisnis cukup lewat obrolan.
		</p>

		<ul class="space-y-2 rounded-xl bg-[#F8FAF9] border border-[#E5E7EB] p-3.5">
			{#each benefits as item}
				<li class="flex items-start gap-2 text-xs font-inter text-[#374151]">
					<svg class="w-3.5 h-3.5 text-[#0E6B2B] mt-0.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<polyline points="20 6 9 17 4 12" />
					</svg>
					<span>{item}</span>
				</li>
			{/each}
		</ul>

		<div class="flex flex-col gap-2 pt-1">
			<button
				type="button"
				onclick={onUpgrade}
				class="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0E6B2B] hover:bg-[#0B5522] text-white text-xs sm:text-sm font-inter font-semibold transition-colors cursor-pointer"
			>
				<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<path d="M2 18h20" />
					<path d="M4 15l2-9 6 4 6-4 2 9H4z" />
				</svg>
				<span>Upgrade ke Paket Pro</span>
			</button>

			<button
				type="button"
				onclick={onClose}
				class="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-[#D1D5DB] hover:bg-[#F3F4F6] text-xs font-inter font-medium text-[#374151] transition-colors cursor-pointer"
			>
				<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<line x1="18" y1="6" x2="6" y2="18" />
					<line x1="6" y1="6" x2="18" y2="18" />
				</svg>
				<span>Tutup Panel</span>
			</button>
		</div>
	</div>
</div>
