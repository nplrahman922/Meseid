<script lang="ts">
	import type { KbSheetPickerConfig, KbSheetSourceMode } from '../knowledge-base.types';

	interface Props {
		connectMethod: 'picker' | 'create_drive' | 'public_url';
		pickerConfig: KbSheetPickerConfig | null;
		selectedDriveFile: { id: string; name: string; url: string } | null;
		publicUrlInput: string;
		newSheetTitle: string;
		newSheetTabName: string;
		csvFileName: string;
		csvRowCount: number;
		busy: boolean;
		onSelectMethod: (method: 'picker' | 'create_drive' | 'public_url') => void;
		onOpenPicker: () => void;
		onChangePublicUrl: (val: string) => void;
		onChangeNewTitle: (val: string) => void;
		onChangeNewTabName: (val: string) => void;
		onUploadCsvFile: (file: File | null) => void;
	}

	let {
		connectMethod,
		pickerConfig,
		selectedDriveFile,
		publicUrlInput,
		newSheetTitle,
		newSheetTabName,
		csvFileName,
		csvRowCount,
		busy,
		onSelectMethod,
		onOpenPicker,
		onChangePublicUrl,
		onChangeNewTitle,
		onChangeNewTabName,
		onUploadCsvFile
	}: Props = $props();

	let hasDriveScope = $derived(Boolean(pickerConfig?.hasDriveScope));
	let canUsePicker = $derived(Boolean(pickerConfig?.pickerEnabled && pickerConfig?.hasDriveScope && pickerConfig?.accessToken));

	function handleCsvChange(e: Event) {
		const target = e.currentTarget as HTMLInputElement;
		onUploadCsvFile(target.files?.[0] || null);
	}
</script>

<div class="space-y-4">
	<div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
		<button
			type="button"
			onclick={() => onSelectMethod('picker')}
			class="p-3 rounded-xl border text-left transition-colors cursor-pointer space-y-1 {connectMethod === 'picker' ? 'border-[#0E6B2B] bg-[#F0FDF4]' : 'border-[#E5E7EB] bg-white hover:bg-gray-50'}"
		>
			<div class="flex items-center gap-1.5 text-xs font-intel font-semibold text-[#111111]">
				<svg class="w-4 h-4 text-[#0E6B2B] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
				</svg>
				<span>Google Drive</span>
			</div>
			<p class="text-[11px] text-[#6B7280] font-intel">Pilih Sheet privat via Google Picker</p>
		</button>

		<button
			type="button"
			onclick={() => onSelectMethod('create_drive')}
			class="p-3 rounded-xl border text-left transition-colors cursor-pointer space-y-1 {connectMethod === 'create_drive' ? 'border-[#0E6B2B] bg-[#F0FDF4]' : 'border-[#E5E7EB] bg-white hover:bg-gray-50'}"
		>
			<div class="flex items-center gap-1.5 text-xs font-intel font-semibold text-[#111111]">
				<svg class="w-4 h-4 text-[#0E6B2B] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
					<line x1="12" y1="8" x2="12" y2="16" />
					<line x1="8" y1="12" x2="16" y2="12" />
				</svg>
				<span>Buat Sheet Baru</span>
			</div>
			<p class="text-[11px] text-[#6B7280] font-intel">Buat baru di Drive (opsional impor CSV)</p>
		</button>

		<button
			type="button"
			onclick={() => onSelectMethod('public_url')}
			class="p-3 rounded-xl border text-left transition-colors cursor-pointer space-y-1 {connectMethod === 'public_url' ? 'border-[#0E6B2B] bg-[#F0FDF4]' : 'border-[#E5E7EB] bg-white hover:bg-gray-50'}"
		>
			<div class="flex items-center gap-1.5 text-xs font-intel font-semibold text-[#111111]">
				<svg class="w-4 h-4 text-[#0E6B2B] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
					<path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
				</svg>
				<span>Tautan Read-Only</span>
			</div>
			<p class="text-[11px] text-[#6B7280] font-intel">Tempel link Google Sheets publik</p>
		</button>
	</div>

	{#if connectMethod === 'picker'}
		<div class="p-4 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] space-y-3">
			{#if !hasDriveScope}
				<p class="text-xs font-intel text-[#4B5563] leading-relaxed">
					Izin Google Drive belum aktif. Hubungkan akun Google Drive agar Meseid dapat membaca Google Sheets privat Anda secara aman.
				</p>
				<a
					href="/api/auth/google?features=calendar,drive&returnUrl=/dashboard?tab=knowledge-base"
					class="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-intel font-medium rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white transition-colors"
				>
					<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
						<polyline points="15 3 21 3 21 9" />
						<line x1="10" y1="14" x2="21" y2="3" />
					</svg>
					<span>Hubungkan Google Drive</span>
				</a>
			{:else if canUsePicker}
				<div class="flex flex-wrap items-center justify-between gap-3">
					<div class="text-xs font-intel text-[#374151]">
						{#if selectedDriveFile}
							File terpilih: <strong class="text-[#0E6B2B]">{selectedDriveFile.name}</strong>
						{:else}
							Pilih file Google Sheets langsung dari Google Drive Anda.
						{/if}
					</div>
					<button
						type="button"
						disabled={busy}
						onclick={onOpenPicker}
						class="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-intel font-medium rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white cursor-pointer disabled:opacity-50"
					>
						<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
							<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
						</svg>
						<span>{selectedDriveFile ? 'Ganti File' : 'Pilih dari Google Drive'}</span>
					</button>
				</div>
			{:else}
				<p class="text-xs font-intel text-[#4B5563] leading-relaxed">
					Google Picker belum dikonfigurasi pada server ini (`GOOGLE_PICKER_API_KEY` / `GOOGLE_APP_ID`). Anda tetap dapat menggunakan opsi <strong>Buat Sheet Baru</strong> di Google Drive atau <strong>Tautan Read-Only</strong>.
				</p>
			{/if}
		</div>
	{:else if connectMethod === 'create_drive'}
		<div class="p-4 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] space-y-3">
			{#if !hasDriveScope}
				<p class="text-xs font-intel text-[#4B5563]">
					Hubungkan Google Drive terlebih dahulu agar Meseid bisa membuatkan file Google Sheets baru di folder usaha Anda.
				</p>
				<a
					href="/api/auth/google?features=calendar,drive&returnUrl=/dashboard?tab=knowledge-base"
					class="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-intel font-medium rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white"
				>
					<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
						<polyline points="15 3 21 3 21 9" />
						<line x1="10" y1="14" x2="21" y2="3" />
					</svg>
					<span>Hubungkan Google Drive</span>
				</a>
			{:else}
				<div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-intel">
					<label class="block space-y-1">
						<span class="font-medium text-[#111111]">Nama File Google Sheets Baru</span>
						<input
							type="text"
							value={newSheetTitle}
							oninput={(e) => onChangeNewTitle((e.currentTarget as HTMLInputElement).value)}
							placeholder="Contoh: Stok Produk / Ketersediaan Mentor"
							class="w-full px-3 py-2 bg-white border border-[#D1D5DB] rounded-xl text-xs"
						/>
					</label>
					<label class="block space-y-1">
						<span class="font-medium text-[#111111]">Nama Tab Awal</span>
						<input
							type="text"
							value={newSheetTabName}
							oninput={(e) => onChangeNewTabName((e.currentTarget as HTMLInputElement).value)}
							placeholder="Data Utama"
							class="w-full px-3 py-2 bg-white border border-[#D1D5DB] rounded-xl text-xs"
						/>
					</label>
				</div>

				<div class="space-y-1 text-xs font-intel">
					<span class="font-medium text-[#111111] block">Isi Data Awal dari File CSV (Opsional)</span>
					<input
						type="file"
						accept=".csv,text/csv"
						onchange={handleCsvChange}
						class="block w-full text-xs text-[#4B5563] file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-[#D1D5DB] file:bg-white file:text-xs file:font-medium file:text-[#111111] hover:file:bg-gray-50"
					/>
					{#if csvFileName}
						<p class="text-[11px] text-[#0E6B2B]">
							Berkas CSV terbaca: {csvFileName} ({csvRowCount} baris data siap disalin ke Google Sheets baru).
						</p>
					{/if}
				</div>
			{/if}
		</div>
	{:else}
		<div class="p-4 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] space-y-3 text-xs font-intel">
			<label class="block space-y-1">
				<span class="font-medium text-[#111111]">Tautan (URL) Google Sheets</span>
				<input
					type="url"
					value={publicUrlInput}
					oninput={(e) => onChangePublicUrl((e.currentTarget as HTMLInputElement).value)}
					placeholder="https://docs.google.com/spreadsheets/d/..."
					class="w-full px-3 py-2 bg-white border border-[#D1D5DB] rounded-xl text-xs"
				/>
			</label>
			<div class="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-800 leading-relaxed">
				Pastikan akses berbagi pada Google Sheets disetel ke <strong>Siapa saja yang memiliki link (Pelihat)</strong>. Untuk data privat atau sensitif, sangat disarankan memilih jalur <strong>Google Drive</strong>.
			</div>
		</div>
	{/if}
</div>
