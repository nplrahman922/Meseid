<script lang="ts">
	import type { InspectKbSheetResponse } from '../knowledge-base.types';

	interface Props {
		inspectResult: InspectKbSheetResponse;
		selectedSheetName: string;
		headerRowIndex: number;
		selectedColumns: string[];
		reloading: boolean;
		onChangeTab: (sheetName: string, gid: string | null) => void;
		onChangeHeaderRow: (rowIdx: number) => void;
		onReloadInspect: () => void;
		onToggleColumn: (col: string) => void;
		onSelectAllColumns: () => void;
		onClearColumns: () => void;
	}

	let {
		inspectResult,
		selectedSheetName,
		headerRowIndex,
		selectedColumns,
		reloading,
		onChangeTab,
		onChangeHeaderRow,
		onReloadInspect,
		onToggleColumn,
		onSelectAllColumns,
		onClearColumns
	}: Props = $props();

	let visiblePreviewColumns = $derived(
		inspectResult.headers.filter((h) => selectedColumns.includes(h))
	);
</script>

<div class="space-y-4 text-xs font-inter">
	<!-- Pemilih Tab & Baris Header -->
	<div class="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E5E5DF]">
		<label class="sm:col-span-6 block space-y-1">
			<span class="font-medium text-[#1F2421]">Tab Lembar Kerja</span>
			{#if inspectResult.sheets.length > 1}
				<select
					value={selectedSheetName}
					onchange={(e) => {
						const name = (e.currentTarget as HTMLSelectElement).value;
						const match = inspectResult.sheets.find((s) => s.title === name);
						onChangeTab(name, match?.gid ?? null);
					}}
					class="w-full px-3 py-2 bg-white border border-[#D1D5DB] rounded-xl text-xs"
				>
					{#each inspectResult.sheets as s}
						<option value={s.title}>{s.title}</option>
					{/each}
				</select>
			{:else}
				<input
					type="text"
					value={selectedSheetName}
					oninput={(e) => onChangeTab((e.currentTarget as HTMLInputElement).value, null)}
					placeholder="Nama tab (mis. Sheet1)"
					class="w-full px-3 py-2 bg-white border border-[#D1D5DB] rounded-xl text-xs"
				/>
			{/if}
		</label>

		<label class="sm:col-span-3 block space-y-1">
			<span class="font-medium text-[#1F2421]">Baris Header (1-20)</span>
			<input
				type="number"
				min="1"
				max="20"
				value={headerRowIndex}
				oninput={(e) => onChangeHeaderRow(Number((e.currentTarget as HTMLInputElement).value) || 1)}
				class="w-full px-3 py-2 bg-white border border-[#D1D5DB] rounded-xl text-xs"
			/>
		</label>

		<div class="sm:col-span-3">
			<button
				type="button"
				disabled={reloading}
				onclick={onReloadInspect}
				class="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-[#D1D5DB] bg-white hover:bg-gray-50 text-[#1F2421] font-medium cursor-pointer disabled:opacity-50"
			>
				<svg class="w-3.5 h-3.5 {reloading ? 'animate-spin text-[#1D5E37]' : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<path d="M21 12a9 9 0 1 1-2.64-6.36" />
					<polyline points="21 3 21 9 15 9" />
				</svg>
				<span>{reloading ? 'Memuat...' : 'Muat Ulang'}</span>
			</button>
		</div>
	</div>

	<!-- Keamanan Kolom (Column Allowlist) -->
	<div class="space-y-2">
		<div class="flex flex-wrap items-center justify-between gap-2">
			<div class="font-semibold text-[#1F2421]">
				Pilih Kolom yang Boleh Dibaca AI ({selectedColumns.length}/{inspectResult.headers.length})
			</div>
			<div class="flex items-center gap-2 text-[11px]">
				<button type="button" onclick={onSelectAllColumns} class="text-[#1D5E37] hover:underline cursor-pointer">
					Pilih Semua
				</button>
				<span class="text-[#D1D5DB]">|</span>
				<button type="button" onclick={onClearColumns} class="text-[#6B726D] hover:underline cursor-pointer">
					Kosongkan
				</button>
			</div>
		</div>

		<p class="text-[11px] text-[#6B726D] leading-relaxed">
			Kolom yang <strong>tidak dicentang</strong> akan dibuang oleh sistem sebelum masuk ke AI. Hilangkan centang pada kolom sensitif (seperti nomor WA pribadi, nama supplier, atau harga modal) untuk KB Publik.
		</p>

		<div class="flex flex-wrap gap-2">
			{#each inspectResult.headers as col}
				{@const checked = selectedColumns.includes(col)}
				<label class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer transition-colors {checked ? 'bg-[#EEF5F0] border-[#1D5E37] text-[#1D5E37] font-medium' : 'bg-white border-[#E5E5DF] text-[#6B726D] hover:bg-gray-50'}">
					<input
						type="checkbox"
						{checked}
						onchange={() => onToggleColumn(col)}
						class="accent-[#1D5E37] rounded"
					/>
					<span>{col}</span>
				</label>
			{/each}
		</div>
	</div>

	<!-- Pratinjau Langsung (Hanya Kolom Tercentang) -->
	<div class="space-y-1.5">
		<div class="flex items-center justify-between text-[11px] text-[#6B726D]">
			<span class="font-medium text-[#1F2421]">Pratinjau Data yang Akan Dilihat AI</span>
			<span>Menampilkan {inspectResult.previewRows.length} dari {inspectResult.totalValidRows} baris valid</span>
		</div>

		{#if visiblePreviewColumns.length === 0}
			<div class="p-4 rounded-xl border border-amber-200 bg-amber-50 text-amber-800 text-xs text-center">
				Pilih minimal 1 kolom di atas untuk melihat pratinjau data AI.
			</div>
		{:else}
			<div class="overflow-x-auto rounded-xl border border-[#E5E5DF]">
				<table class="w-full text-left text-[11px]">
					<thead class="bg-[#FAF9F6] text-[#374151] border-b border-[#E5E5DF]">
						<tr>
							{#each visiblePreviewColumns as col}
								<th class="py-2 px-2.5 font-semibold whitespace-nowrap">{col}</th>
							{/each}
						</tr>
					</thead>
					<tbody class="divide-y divide-[#F3F3EE] bg-white">
						{#if inspectResult.previewRows.length === 0}
							<tr>
								<td colspan={visiblePreviewColumns.length} class="py-4 text-center text-[#8A918C]">
									Belum ada baris data di bawah baris header ke-{headerRowIndex}.
								</td>
							</tr>
						{:else}
							{#each inspectResult.previewRows as row}
								<tr>
									{#each visiblePreviewColumns as col}
										<td class="py-2 px-2.5 text-[#374151] max-w-[180px] truncate" title={row[col] || ''}>
											{row[col] || '-'}
										</td>
									{/each}
								</tr>
							{/each}
						{/if}
					</tbody>
				</table>
			</div>
		{/if}
	</div>
</div>
