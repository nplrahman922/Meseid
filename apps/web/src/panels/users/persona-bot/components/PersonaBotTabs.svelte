<script lang="ts">
	interface Props {
		viewMode: 'roots' | 'tree';
		onSelectView: (mode: 'roots' | 'tree') => void;
	}

	let { viewMode = 'roots', onSelectView }: Props = $props();
</script>

<div class="bg-white rounded-2xl border border-[#E5E5DF] p-2 shadow-xs">
	<div class="grid grid-cols-2 gap-2">
		<button
			type="button"
			onclick={() => onSelectView('roots')}
			class="flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs sm:text-sm font-inter font-medium transition-all cursor-pointer {viewMode === 'roots' ? 'bg-[#1D5E37] text-white shadow-xs' : 'text-[#4B5563] hover:text-[#1F2421] hover:bg-[#FAF9F6]'}"
		>
			<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<path d="M12 20h9" />
				<path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
			</svg>
			<span>Pengaturan Induk</span>
		</button>

		<button
			type="button"
			onclick={() => onSelectView('tree')}
			class="flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs sm:text-sm font-inter font-medium transition-all cursor-pointer {viewMode === 'tree' ? 'bg-[#1D5E37] text-white shadow-xs' : 'text-[#4B5563] hover:text-[#1F2421] hover:bg-[#FAF9F6]'}"
		>
			<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<circle cx="12" cy="5" r="2" />
				<circle cx="6" cy="19" r="2" />
				<circle cx="18" cy="19" r="2" />
				<path d="M12 7v5m0 0-6 5m6-5 6 5" />
			</svg>
			<span>Peta Pohon Persona</span>
		</button>
	</div>
</div>
