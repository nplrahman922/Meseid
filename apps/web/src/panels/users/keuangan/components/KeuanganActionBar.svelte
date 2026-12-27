<script lang="ts">
	interface Props {
		fromDate: string;
		toDate: string;
		searchQuery: string;
		exporting?: boolean;
		onApplyFilter: () => void;
		onAddTransaction: () => void;
		onExportExcel: () => void;
		onExportPdf: () => void;
	}

	let {
		fromDate = $bindable(),
		toDate = $bindable(),
		searchQuery = $bindable(),
		exporting = false,
		onApplyFilter,
		onAddTransaction,
		onExportExcel,
		onExportPdf,
	}: Props = $props();
</script>

<div class="flex flex-col lg:flex-row lg:items-end justify-between gap-4 bg-white p-5 rounded-2xl border border-[#E5E5DF]">
	<div class="flex flex-wrap items-end gap-3 text-xs">
		<label class="block space-y-1.5">
			<span class="block text-[#6B726D] font-medium">Dari Tanggal</span>
			<input type="date" bind:value={fromDate} class="px-3 py-2 border border-[#D1D5DB] rounded-xl text-xs" />
		</label>
		<label class="block space-y-1.5">
			<span class="block text-[#6B726D] font-medium">Sampai Tanggal</span>
			<input type="date" bind:value={toDate} class="px-3 py-2 border border-[#D1D5DB] rounded-xl text-xs" />
		</label>
		<label class="block space-y-1.5">
			<span class="block text-[#6B726D] font-medium">Kata Kunci</span>
			<input
				bind:value={searchQuery}
				placeholder="Deskripsi atau nomor JU..."
				class="px-3.5 py-2 border border-[#D1D5DB] rounded-xl w-48 sm:w-56 text-xs"
			/>
		</label>
		<button
			type="button"
			onclick={onApplyFilter}
			class="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#1F2421] bg-white border border-[#DCDCD5] hover:bg-[#F3F3EE] rounded-xl cursor-pointer"
		>
			<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
			</svg>
			<span>Terapkan Filter</span>
		</button>
	</div>

	<div class="flex flex-wrap items-center gap-2.5 pt-2 lg:pt-0">
		<button
			type="button"
			onclick={onAddTransaction}
			class="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-inter font-medium text-white bg-[#1D5E37] hover:bg-[#164A2B] transition-colors rounded-xl cursor-pointer shadow-xs"
		>
			<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<line x1="12" y1="5" x2="12" y2="19" />
				<line x1="5" y1="12" x2="19" y2="12" />
			</svg>
			<span>Tambah Transaksi</span>
		</button>
		<button
			type="button"
			disabled={exporting}
			onclick={onExportPdf}
			class="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-inter font-medium text-[#1F2421] bg-white border border-[#D1D5DB] hover:bg-[#F3F3EE] rounded-xl cursor-pointer disabled:opacity-50"
		>
			<svg class="w-3.5 h-3.5 shrink-0 text-red-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
				<polyline points="14 2 14 8 20 8" />
				<line x1="12" y1="18" x2="12" y2="12" />
				<polyline points="9 15 12 18 15 15" />
			</svg>
			<span>Ekspor PDF</span>
		</button>
		<button
			type="button"
			disabled={exporting}
			onclick={onExportExcel}
			class="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-inter font-medium text-[#1F2421] bg-white border border-[#DCDCD5] hover:bg-[#F3F3EE] rounded-xl cursor-pointer disabled:opacity-50"
		>
			<svg class="w-3.5 h-3.5 shrink-0 text-[#1D5E37]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
				<line x1="3" y1="9" x2="21" y2="9" />
				<line x1="9" y1="9" x2="9" y2="21" />
			</svg>
			<span>Ekspor XLSX</span>
		</button>
	</div>
</div>
