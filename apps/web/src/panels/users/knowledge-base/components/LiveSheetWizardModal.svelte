<script lang="ts">
	import { openGoogleSpreadsheetPicker } from '../../../../lib/google-picker';
	import {
		buildInspectSnapshotFromSheet,
		createDriveKbSheet,
		createLiveSheetSource,
		fetchKbSheetPickerConfig,
		inspectKbSheet,
		parseLocalCsvText,
		updateLiveSheetSource
	} from '../knowledge-base-sheets-api.service';
	import type {
		InspectKbSheetResponse,
		KbSheetPickerConfig,
		KbSheetSource,
		KbSheetSourceMode
	} from '../knowledge-base.types';
	import LiveSheetWizardStep1 from './LiveSheetWizardStep1.svelte';
	import LiveSheetWizardStep2 from './LiveSheetWizardStep2.svelte';
	import LiveSheetWizardStep3 from './LiveSheetWizardStep3.svelte';

	interface Props {
		isOpen?: boolean;
		editingSheet?: KbSheetSource | null;
		onSaved?: (sheet: KbSheetSource, isEdit: boolean) => void;
		onClose: () => void;
	}

	let { isOpen = false, editingSheet = null, onSaved, onClose }: Props = $props();

	let step = $state<1 | 2 | 3>(1);
	let connectMethod = $state<'picker' | 'create_drive' | 'public_url'>('public_url');
	let pickerConfig = $state<KbSheetPickerConfig | null>(null);
	let selectedDriveFile = $state<{ id: string; name: string; url: string } | null>(null);
	let publicUrlInput = $state('');
	let newSheetTitle = $state('');
	let newSheetTabName = $state('Data Utama');
	let csvHeaders = $state<string[]>([]);
	let csvRows = $state<string[][]>([]);
	let csvFileName = $state('');

	let activeSourceMode = $state<KbSheetSourceMode>('public_url');
	let activeSpreadsheetIdOrUrl = $state('');
	let inspectResult = $state<InspectKbSheetResponse | null>(null);
	let selectedSheetName = $state('');
	let selectedSheetGid = $state<string | null>(null);
	let headerRowIndex = $state(1);
	let selectedColumns = $state<string[]>([]);

	let titleInput = $state('');
	let categoryInput = $state('Data Langsung');
	let isInternal = $state(false);
	let syncTtlSeconds = $state(180);
	let aiInstructions = $state('');

	let busy = $state(false);
	let errorMsg = $state('');

	$effect(() => {
		if (!isOpen) return;
		errorMsg = '';
		busy = false;
		fetchKbSheetPickerConfig()
			.then((cfg) => {
				pickerConfig = cfg;
				if (!editingSheet) {
					connectMethod = cfg.pickerEnabled && cfg.hasDriveScope ? 'picker' : cfg.hasDriveScope ? 'create_drive' : 'public_url';
				}
			})
			.catch(() => {});

		if (editingSheet) {
			step = 2;
			activeSourceMode = editingSheet.source_mode;
			activeSpreadsheetIdOrUrl = editingSheet.spreadsheet_url || editingSheet.spreadsheet_id;
			selectedSheetName = editingSheet.sheet_name;
			selectedSheetGid = editingSheet.sheet_gid;
			headerRowIndex = editingSheet.header_row_index || 1;
			selectedColumns = [...editingSheet.selected_columns];
			titleInput = editingSheet.title;
			categoryInput = editingSheet.category || 'Data Langsung';
			isInternal = Boolean(editingSheet.is_internal);
			syncTtlSeconds = editingSheet.sync_ttl_seconds || 180;
			aiInstructions = editingSheet.ai_instructions || '';
			inspectResult = buildInspectSnapshotFromSheet(editingSheet);
		} else {
			resetForCreate();
		}
	});

	function resetForCreate() {
		step = 1;
		selectedDriveFile = null;
		publicUrlInput = '';
		newSheetTitle = '';
		newSheetTabName = 'Data Utama';
		csvHeaders = [];
		csvRows = [];
		csvFileName = '';
		inspectResult = null;
		selectedSheetName = '';
		selectedSheetGid = null;
		headerRowIndex = 1;
		selectedColumns = [];
		titleInput = '';
		categoryInput = 'Data Langsung';
		isInternal = false;
		syncTtlSeconds = 180;
		aiInstructions = '';
	}

	async function handleOpenPicker() {
		if (!pickerConfig?.apiKey || !pickerConfig?.appId || !pickerConfig?.accessToken) return;
		errorMsg = '';
		try {
			const picked = await openGoogleSpreadsheetPicker({
				apiKey: pickerConfig.apiKey,
				appId: pickerConfig.appId,
				accessToken: pickerConfig.accessToken
			});
			if (picked) {
				selectedDriveFile = picked;
				if (!titleInput) titleInput = picked.name;
			}
		} catch (err: any) {
			errorMsg = err?.message || 'Gagal membuka Google Picker.';
		}
	}

	async function handleCsvUpload(file: File | null) {
		if (!file) {
			csvFileName = '';
			csvHeaders = [];
			csvRows = [];
			return;
		}
		const text = await file.text();
		const parsed = parseLocalCsvText(text);
		csvFileName = file.name;
		csvHeaders = parsed.headers;
		csvRows = parsed.rows;
		if (!newSheetTitle) {
			newSheetTitle = file.name.replace(/\.csv$/i, '').replace(/[_-]+/g, ' ').trim();
		}
	}

	async function runInspect(mode: KbSheetSourceMode, target: string, sheetName?: string, gid?: string | null, hdrRow = 1) {
		busy = true;
		errorMsg = '';
		try {
			const res = await inspectKbSheet({
				sourceMode: mode,
				spreadsheetUrlOrId: target,
				sheetName: sheetName || undefined,
				sheetGid: gid || undefined,
				headerRowIndex: hdrRow
			});
			inspectResult = res;
			activeSourceMode = mode;
			activeSpreadsheetIdOrUrl = res.spreadsheetUrl || res.spreadsheetId;
			selectedSheetName = res.activeSheetName;
			selectedSheetGid = res.activeSheetGid;
			headerRowIndex = res.headerRowIndex;
			if (!editingSheet || selectedColumns.length === 0) {
				selectedColumns = [...res.headers];
			} else {
				const validSet = new Set(res.headers);
				const kept = selectedColumns.filter((c) => validSet.has(c));
				selectedColumns = kept.length > 0 ? kept : [...res.headers];
			}
			if (!titleInput.trim()) {
				titleInput = res.spreadsheetTitle || 'Live Spreadsheet';
			}
			step = 2;
		} catch (err: any) {
			errorMsg = err?.message || 'Gagal memeriksa isi Google Sheets.';
		} finally {
			busy = false;
		}
	}

	async function handleStep1Next() {
		errorMsg = '';
		if (connectMethod === 'picker') {
			if (!selectedDriveFile) {
				errorMsg = 'Pilih file Google Sheets terlebih dahulu melalui tombol Google Picker.';
				return;
			}
			await runInspect('google_drive', selectedDriveFile.id, undefined, null, 1);
		} else if (connectMethod === 'create_drive') {
			if (!newSheetTitle.trim()) {
				errorMsg = 'Nama file Google Sheets baru wajib diisi.';
				return;
			}
			busy = true;
			try {
				const created = await createDriveKbSheet({
					title: newSheetTitle.trim(),
					sheetName: newSheetTabName.trim() || 'Data Utama',
					headers: csvHeaders.length > 0 ? csvHeaders : undefined,
					initialRows: csvRows.length > 0 ? csvRows : undefined
				});
				titleInput = created.title;
				await runInspect('google_drive', created.spreadsheetId, created.sheetName, null, 1);
			} catch (err: any) {
				errorMsg = err?.message || 'Gagal membuat Google Sheets baru.';
				busy = false;
			}
		} else {
			if (!publicUrlInput.trim()) {
				errorMsg = 'Tempel tautan Google Sheets terlebih dahulu.';
				return;
			}
			await runInspect('public_url', publicUrlInput.trim(), undefined, null, 1);
		}
	}

	async function handleSave() {
		if (!titleInput.trim()) {
			errorMsg = 'Judul sumber Live Spreadsheet wajib diisi.';
			return;
		}
		if (selectedColumns.length === 0) {
			errorMsg = 'Pilih minimal 1 kolom yang boleh dibaca AI.';
			return;
		}

		busy = true;
		errorMsg = '';
		try {
			let saved: KbSheetSource;
			if (editingSheet) {
				saved = await updateLiveSheetSource(editingSheet.id, {
					title: titleInput.trim(),
					category: categoryInput.trim() || 'Data Langsung',
					sheetName: selectedSheetName.trim() || editingSheet.sheet_name,
					sheetGid: selectedSheetGid,
					headerRowIndex,
					selectedColumns,
					isInternal,
					aiInstructions: aiInstructions.trim() || null,
					syncTtlSeconds
				});
			} else {
				saved = await createLiveSheetSource({
					title: titleInput.trim(),
					category: categoryInput.trim() || 'Data Langsung',
					sourceMode: activeSourceMode,
					spreadsheetUrlOrId: activeSpreadsheetIdOrUrl,
					sheetName: selectedSheetName.trim() || undefined,
					sheetGid: selectedSheetGid || undefined,
					headerRowIndex,
					selectedColumns,
					isInternal,
					isActive: true,
					aiInstructions: aiInstructions.trim() || null,
					syncTtlSeconds
				});
			}
			onSaved?.(saved, Boolean(editingSheet));
			onClose();
		} catch (err: any) {
			errorMsg = err?.message || 'Gagal menyimpan sumber Live Spreadsheet.';
		} finally {
			busy = false;
		}
	}
</script>

{#if isOpen}
	<div class="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 overflow-y-auto">
		<div class="bg-white rounded-2xl border border-[#E5E7EB] w-full max-w-2xl p-5 sm:p-6 space-y-5 shadow-xl my-auto">
			<!-- Header & Stepper -->
			<div class="space-y-3">
				<div class="flex items-center justify-between">
					<h3 class="text-base font-intel font-semibold text-[#111111]">
						{editingSheet ? 'Atur Sumber Live Spreadsheet' : 'Hubungkan Live Spreadsheet'}
					</h3>
					<button type="button" onclick={onClose} aria-label="Tutup modal" class="p-1.5 rounded-lg text-[#6B7280] hover:text-[#111111] hover:bg-gray-100 cursor-pointer">
						<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
							<line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
						</svg>
					</button>
				</div>
				<div class="flex items-center gap-2 text-[11px] font-intel">
					<span class="px-2.5 py-1 rounded-full {step === 1 ? 'bg-[#0E6B2B] text-white font-medium' : 'bg-[#F0FDF4] text-[#0E6B2B]'}">1. Pilih Sumber</span>
					<span class="text-[#D1D5DB]">/</span>
					<span class="px-2.5 py-1 rounded-full {step === 2 ? 'bg-[#0E6B2B] text-white font-medium' : step > 2 ? 'bg-[#F0FDF4] text-[#0E6B2B]' : 'bg-gray-100 text-[#6B7280]'}">2. Tab &amp; Keamanan Kolom</span>
					<span class="text-[#D1D5DB]">/</span>
					<span class="px-2.5 py-1 rounded-full {step === 3 ? 'bg-[#0E6B2B] text-white font-medium' : 'bg-gray-100 text-[#6B7280]'}">3. Visibilitas &amp; Aturan AI</span>
				</div>
			</div>

			{#if errorMsg}
				<div class="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-intel text-red-700">
					{errorMsg}
				</div>
			{/if}

			<!-- Body Step -->
			{#if step === 1}
				<LiveSheetWizardStep1
					{connectMethod}
					{pickerConfig}
					{selectedDriveFile}
					{publicUrlInput}
					{newSheetTitle}
					{newSheetTabName}
					{csvFileName}
					csvRowCount={csvRows.length}
					{busy}
					onSelectMethod={(m) => (connectMethod = m)}
					onOpenPicker={handleOpenPicker}
					onChangePublicUrl={(v) => (publicUrlInput = v)}
					onChangeNewTitle={(v) => (newSheetTitle = v)}
					onChangeNewTabName={(v) => (newSheetTabName = v)}
					onUploadCsvFile={handleCsvUpload}
				/>
			{:else if step === 2 && inspectResult}
				<LiveSheetWizardStep2
					{inspectResult}
					{selectedSheetName}
					{headerRowIndex}
					{selectedColumns}
					reloading={busy}
					onChangeTab={(name, gid) => {
						selectedSheetName = name;
						selectedSheetGid = gid;
					}}
					onChangeHeaderRow={(r) => (headerRowIndex = Math.max(1, Math.min(20, r)))}
					onReloadInspect={() =>
						runInspect(activeSourceMode, activeSpreadsheetIdOrUrl, selectedSheetName, selectedSheetGid, headerRowIndex)
					}
					onToggleColumn={(col) => {
						selectedColumns = selectedColumns.includes(col)
							? selectedColumns.filter((c) => c !== col)
							: [...selectedColumns, col];
					}}
					onSelectAllColumns={() => (selectedColumns = [...(inspectResult?.headers || [])])}
					onClearColumns={() => (selectedColumns = [])}
				/>
			{:else if step === 3}
				<LiveSheetWizardStep3
					{titleInput}
					{categoryInput}
					{isInternal}
					{syncTtlSeconds}
					{aiInstructions}
					onChangeTitle={(v) => (titleInput = v)}
					onChangeCategory={(v) => (categoryInput = v)}
					onChangeIsInternal={(v) => (isInternal = v)}
					onChangeSyncTtl={(v) => (syncTtlSeconds = v)}
					onChangeAiInstructions={(v) => (aiInstructions = v)}
				/>
			{/if}

			<!-- Footer Buttons -->
			<div class="flex items-center justify-between gap-3 pt-2 border-t border-[#F3F4F6]">
				<button type="button" onclick={onClose} class="px-4 py-2 text-xs font-intel font-medium border border-[#D1D5DB] rounded-xl text-[#374151] hover:bg-gray-50 cursor-pointer">
					Batal
				</button>
				<div class="flex items-center gap-2">
					{#if (step === 2 && !editingSheet) || step === 3}
						<button type="button" onclick={() => (step = step === 3 ? 2 : 1)} class="px-4 py-2 text-xs font-intel font-medium border border-[#D1D5DB] rounded-xl text-[#374151] hover:bg-gray-50 cursor-pointer">
							Kembali
						</button>
					{/if}
					{#if step === 1}
						<button type="button" disabled={busy} onclick={handleStep1Next} class="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-intel font-medium text-[#111111] bg-[#1ED10E] hover:bg-[#1bb80d] rounded-xl cursor-pointer disabled:opacity-50">
							<span>{busy ? 'Memeriksa...' : 'Periksa & Lanjut'}</span>
							<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6" /></svg>
						</button>
					{:else if step === 2}
						<button type="button" disabled={busy || selectedColumns.length === 0} onclick={() => (step = 3)} class="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-intel font-medium text-[#111111] bg-[#1ED10E] hover:bg-[#1bb80d] rounded-xl cursor-pointer disabled:opacity-50">
							<span>Lanjut</span>
							<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6" /></svg>
						</button>
					{:else}
						<button type="button" disabled={busy} onclick={handleSave} class="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-intel font-medium text-[#111111] bg-[#1ED10E] hover:bg-[#1bb80d] rounded-xl cursor-pointer disabled:opacity-50">
							<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12" /></svg>
							<span>{busy ? 'Menyimpan...' : editingSheet ? 'Simpan Perubahan' : 'Simpan & Sinkronkan'}</span>
						</button>
					{/if}
				</div>
			</div>
		</div>
	</div>
{/if}
