<script lang="ts">
	interface Props {
		onAddEntry?: () => void;
		onImportCsv?: () => void;
		onConnectSheet?: () => void;
	}

	let { onAddEntry, onImportCsv, onConnectSheet }: Props = $props();
</script>

<div class="flex flex-wrap items-center gap-3">
	<button
		type="button"
		onclick={onAddEntry}
		class="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-intel font-medium text-[#111111] bg-[#1ED10E] hover:bg-[#1bb80d] transition-colors rounded-xl cursor-pointer shadow-xs"
	>
		<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
			<line x1="12" y1="5" x2="12" y2="19" />
			<line x1="5" y1="12" x2="19" y2="12" />
		</svg>
		<span>Tambah entri</span>
	</button>
	<button
		type="button"
		onclick={onImportCsv}
		class="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-intel font-medium text-[#111111] bg-white border border-[#111111] hover:bg-[#F3F4F6] transition-colors rounded-xl cursor-pointer"
	>
		<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
			<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
			<polyline points="17 8 12 3 7 8" />
			<line x1="12" y1="3" x2="12" y2="15" />
		</svg>
		<span>Import CSV</span>
	</button>
	{#if onConnectSheet}
		<button
			type="button"
			onclick={onConnectSheet}
			class="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-intel font-medium text-[#0E6B2B] bg-[#F0FDF4] border border-[#C6F0C2] hover:bg-[#DCFCE7] transition-colors rounded-xl cursor-pointer"
		>
			<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
				<line x1="3" y1="9" x2="21" y2="9" />
				<line x1="3" y1="15" x2="21" y2="15" />
				<line x1="9" y1="9" x2="9" y2="21" />
			</svg>
			<span>Hubungkan Spreadsheet</span>
		</button>
	{/if}
</div>
