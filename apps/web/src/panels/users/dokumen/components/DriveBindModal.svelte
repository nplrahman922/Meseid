<script lang="ts">
	import type { FinanceSheetBindingRecord } from '../dokumen.types';

	interface Props {
		open?: boolean;
		binding: FinanceSheetBindingRecord | null;
		saving?: boolean;
		onClose: () => void;
		onSubmit: (payload: {
			driveRootFolderId: string | null;
			sheet01Id: string | null;
			sheet02Id: string | null;
			sheet03Id: string | null;
			sheet04Id: string | null;
			exportFolderId: string | null;
		}) => Promise<void>;
	}

	let { open = false, binding, saving = false, onClose, onSubmit }: Props = $props();

	let rootInput = $state('');
	let s01Input = $state('');
	let s02Input = $state('');
	let s03Input = $state('');
	let s04Input = $state('');
	let exportInput = $state('');
	let errMsg = $state('');

	$effect(() => {
		if (open) {
			rootInput = binding?.drive_root_folder_id || '';
			s01Input = binding?.sheet_01_id || '';
			s02Input = binding?.sheet_02_id || '';
			s03Input = binding?.sheet_03_id || '';
			s04Input = binding?.sheet_04_id || '';
			exportInput = binding?.export_folder_id || '';
			errMsg = '';
		}
	});

	function extractDriveId(raw: string): string | null {
		const trimmed = raw.trim();
		if (!trimmed) return null;
		const folderMatch = trimmed.match(/\/folders\/([a-zA-Z0-9_-]+)/);
		if (folderMatch) return folderMatch[1];
		const docMatch = trimmed.match(/\/d\/([a-zA-Z0-9_-]+)/);
		if (docMatch) return docMatch[1];
		const queryIdMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/);
		if (queryIdMatch) return queryIdMatch[1];
		return trimmed;
	}

	async function handleSubmit() {
		errMsg = '';
		try {
			await onSubmit({
				driveRootFolderId: extractDriveId(rootInput),
				sheet01Id: extractDriveId(s01Input),
				sheet02Id: extractDriveId(s02Input),
				sheet03Id: extractDriveId(s03Input),
				sheet04Id: extractDriveId(s04Input),
				exportFolderId: extractDriveId(exportInput),
			});
			onClose();
		} catch (e: any) {
			errMsg = e?.message || 'Gagal menghubungkan file Google Drive. Periksa tautan atau ID Anda.';
		}
	}
</script>

{#if open}
	<div class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
		<div class="bg-white rounded-2xl border border-[#E5E7EB] w-full max-w-lg p-6 space-y-4 shadow-xl">
			<div class="flex items-center justify-between">
				<h3 class="text-base font-intel font-semibold text-[#111111]">
					Tautkan Folder &amp; Spreadsheet Google Drive
				</h3>
				<button type="button" onclick={onClose} class="inline-flex items-center gap-1 text-xs text-[#6B7280] hover:text-[#111111] cursor-pointer">
					<span>Tutup</span>
					<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<line x1="18" y1="6" x2="6" y2="18" />
						<line x1="6" y1="6" x2="18" y2="18" />
					</svg>
				</button>
			</div>

			<p class="text-xs text-[#4B5563] leading-relaxed">
				Tempel tautan (link) folder dan spreadsheet Google Drive yang sudah ada agar Meseid menyinkronkan data pembukuan ke file tersebut.
			</p>

			{#if errMsg}
				<div class="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">{errMsg}</div>
			{/if}

			<div class="space-y-3 text-xs">
				<label class="block space-y-1">
					<span class="font-medium text-[#111111]">Folder Utama Usaha (Meseid / Nama Usaha)</span>
					<input bind:value={rootInput} placeholder="https://drive.google.com/drive/folders/..." class="w-full px-3 py-2 border border-[#D1D5DB] rounded-xl" />
				</label>
				<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
					<label class="block space-y-1">
						<span class="font-medium text-[#111111]">01 Kas &amp; Jurnal</span>
						<input bind:value={s01Input} placeholder="Tautan Spreadsheet 01" class="w-full px-3 py-2 border border-[#D1D5DB] rounded-xl" />
					</label>
					<label class="block space-y-1">
						<span class="font-medium text-[#111111]">02 Utang, Piutang &amp; Aset</span>
						<input bind:value={s02Input} placeholder="Tautan Spreadsheet 02" class="w-full px-3 py-2 border border-[#D1D5DB] rounded-xl" />
					</label>
					<label class="block space-y-1">
						<span class="font-medium text-[#111111]">03 Laporan Keuangan</span>
						<input bind:value={s03Input} placeholder="Tautan Spreadsheet 03" class="w-full px-3 py-2 border border-[#D1D5DB] rounded-xl" />
					</label>
					<label class="block space-y-1">
						<span class="font-medium text-[#111111]">04 Helper SPT PP 55</span>
						<input bind:value={s04Input} placeholder="Tautan Spreadsheet 04" class="w-full px-3 py-2 border border-[#D1D5DB] rounded-xl" />
					</label>
				</div>
				<label class="block space-y-1">
					<span class="font-medium text-[#111111]">05 Folder Arsip Laporan (PDF / XLSX)</span>
					<input bind:value={exportInput} placeholder="Tautan Folder 05" class="w-full px-3 py-2 border border-[#D1D5DB] rounded-xl" />
				</label>
			</div>

			<div class="flex justify-end gap-2.5 pt-2">
				<button type="button" onclick={onClose} class="px-4 py-2 text-xs font-medium border border-[#D1D5DB] rounded-xl cursor-pointer hover:bg-gray-50">
					Batal
				</button>
				<button
					type="button"
					disabled={saving}
					onclick={handleSubmit}
					class="px-4 py-2 text-xs font-medium text-white bg-[#16A34A] hover:bg-[#15803D] rounded-xl cursor-pointer disabled:opacity-50"
				>
					{saving ? 'Menyimpan...' : 'Simpan Tautan'}
				</button>
			</div>
		</div>
	</div>
{/if}
