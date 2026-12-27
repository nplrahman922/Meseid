<script lang="ts">
	interface Props {
		enabled: boolean;
	}

	let { enabled = $bindable(true) }: Props = $props();
</script>

<div class="p-3.5 rounded-xl bg-gray-50 border border-[#E5E5DF] flex items-start justify-between gap-3">
	<div class="flex items-start gap-2.5 min-w-0">
		<div class="mt-0.5 p-1.5 rounded-lg bg-[#EAEFE9] text-[#1D5E37] shrink-0">
			<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
				<path d="M8 9h8" />
				<path d="M8 13h5" />
			</svg>
		</div>
		<div class="space-y-0.5 min-w-0">
			<label for="admin-multi-bubble-toggle" class="block text-xs font-inter font-medium text-[#1F2421] cursor-pointer">
				Balasan Multi-Pesan Natural (1–3 Bubble)
			</label>
			<p class="text-[11px] font-inter text-[#6B726D] leading-snug">
				Admin Toko memecah balasan panjang atau formulir/template bertanda Bubble Terpisah di Knowledge Base menjadi 2–3 pesan berurutan dengan jeda mengetik alami (khusus chat pribadi).
			</p>
		</div>
	</div>
	<label class="relative inline-flex items-center cursor-pointer shrink-0 mt-1">
		<input
			id="admin-multi-bubble-toggle"
			type="checkbox"
			bind:checked={enabled}
			class="sr-only peer"
		/>
		<span class="w-9 h-5 bg-gray-300 peer-focus:outline-none rounded-full peer peer-checked:bg-[#1D5E37] after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:after:translate-x-4"></span>
	</label>
</div>
