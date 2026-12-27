<script lang="ts">
	interface Props {
		open?: boolean;
		busy?: boolean;
		onClose: () => void;
		onRecoverTab: (tabTitle: string) => Promise<void>;
		onRebuildFull: () => Promise<void>;
	}

	let { open = false, busy = false, onClose, onRecoverTab, onRebuildFull }: Props = $props();

	const TAB_OPTIONS = [
		{ group: '01 Kas & Transaksi Harian', value: 'Buku_Kas', label: 'Buku_Kas (Mutasi Kas & Saldo)' },
		{ group: '01 Kas & Transaksi Harian', value: 'Data_Jurnal', label: 'Data_Jurnal (Jurnal Umum Lengkap)' },
		{ group: '01 Kas & Transaksi Harian', value: 'Manajemen_Bukti', label: 'Manajemen_Bukti (Arsip Foto Struk)' },
		{ group: '02 Utang, Piutang & Aset', value: 'Buku_Utang', label: 'Buku_Utang' },
		{ group: '02 Utang, Piutang & Aset', value: 'Buku_Piutang', label: 'Buku_Piutang' },
		{ group: '02 Utang, Piutang & Aset', value: 'Utang_Piutang', label: 'Utang_Piutang (Rekap Jatuh Tempo)' },
		{ group: '02 Utang, Piutang & Aset', value: 'Buku_Aset_Tetap', label: 'Buku_Aset_Tetap' },
		{ group: '03 Laporan Keuangan', value: 'Buku_Besar', label: 'Buku_Besar' },
		{ group: '03 Laporan Keuangan', value: 'Neraca_Saldo', label: 'Neraca_Saldo' },
		{ group: '03 Laporan Keuangan', value: 'Matriks_Mingguan', label: 'Matriks_Mingguan' },
		{ group: '03 Laporan Keuangan', value: 'Pendapatan_Bulanan', label: 'Pendapatan_Bulanan' },
		{ group: '03 Laporan Keuangan', value: 'Bulanan_Komparatif', label: 'Bulanan_Komparatif' },
		{ group: '03 Laporan Keuangan', value: 'Tahunan_12_Bulan', label: 'Tahunan_12_Bulan' },
		{ group: '03 Laporan Keuangan', value: 'Analisis_DER', label: 'Analisis_DER' },
		{ group: '04 Pajak & SPT', value: 'Helper_SPT_Tahunan', label: 'Helper_SPT_Tahunan' },
	];

	let selectedTab = $state('Buku_Kas');
	let recoveryMode = $state<'tab' | 'full'>('tab');
	let errMsg = $state('');

	$effect(() => {
		if (open) errMsg = '';
	});

	async function handleSubmit() {
		errMsg = '';
		try {
			if (recoveryMode === 'tab') {
				await onRecoverTab(selectedTab);
			} else {
				await onRebuildFull();
			}
			onClose();
		} catch (e: any) {
			errMsg = e?.message || 'Pemulihan Google Sheets gagal dijalankan.';
		}
	}
</script>

{#if open}
	<div class="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
		<div class="bg-white rounded-2xl border border-[#E5E5DF] shadow-xl max-w-lg w-full p-5 sm:p-6 space-y-4">
			<div class="flex items-start justify-between gap-3">
				<div>
					<h3 class="text-base font-semibold text-[#1F2421]">Pulihkan Spreadsheet dari Data Meseid</h3>
					<p class="text-xs text-[#6B726D] mt-1">
						Data transaksi Anda tetap tersimpan aman di sistem Meseid. Gunakan pemulihan ini jika ada tab/tabel yang terhapus, bergeser, atau teredit salah secara manual.
					</p>
				</div>
				<button type="button" onclick={onClose} aria-label="Tutup" class="p-1 text-gray-400 hover:text-gray-600 cursor-pointer rounded-lg">
					<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<line x1="18" y1="6" x2="6" y2="18" />
						<line x1="6" y1="6" x2="18" y2="18" />
					</svg>
				</button>
			</div>

			<div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
				<button
					type="button"
					onclick={() => (recoveryMode = 'tab')}
					class="p-3 rounded-xl border text-left transition-colors cursor-pointer {recoveryMode === 'tab'
						? 'border-[#16A34A] bg-[#EEF5F0] text-[#1F2421]'
						: 'border-[#E5E5DF] hover:bg-gray-50 text-[#4B5563]'}"
				>
					<div class="font-semibold">Pulihkan 1 Tab Rusak</div>
					<div class="text-[11px] text-[#6B726D] mt-0.5">Simpan tab lama sebagai arsip cadangan, lalu susun ulang rapi &amp; isi kembali dari catatan Meseid.</div>
				</button>
				<button
					type="button"
					onclick={() => (recoveryMode = 'full')}
					class="p-3 rounded-xl border text-left transition-colors cursor-pointer {recoveryMode === 'full'
						? 'border-amber-500 bg-amber-50 text-[#1F2421]'
						: 'border-[#E5E5DF] hover:bg-gray-50 text-[#4B5563]'}"
				>
					<div class="font-semibold">Buat Ulang 4 File (01–04)</div>
					<div class="text-[11px] text-[#6B726D] mt-0.5">Buat ulang seluruh 4 file Google Sheets baru dari catatan Meseid (jika file hilang atau rusak total).</div>
				</button>
			</div>

			{#if recoveryMode === 'tab'}
				<div>
					<label for="recovery-tab-select" class="block text-xs font-medium text-[#374151] mb-1">Pilih Tab yang Ingin Dipulihkan</label>
					<select
						id="recovery-tab-select"
						bind:value={selectedTab}
						class="w-full px-3 py-2 text-xs rounded-xl border border-[#D1D5DB] focus:outline-none focus:border-[#16A34A]"
					>
						{#each TAB_OPTIONS as opt}
							<option value={opt.value}>{opt.group} — {opt.label}</option>
						{/each}
					</select>
				</div>
			{:else}
				<div class="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 leading-relaxed">
					Sistem akan membuat ulang 4 spreadsheet baru (01–04) di folder Drive Meseid lalu menyusun kembali seluruh data transaksi, utang/piutang, aset, dan laporan dari data yang tersimpan di Meseid.
				</div>
			{/if}

			{#if errMsg}
				<div class="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">{errMsg}</div>
			{/if}

			<div class="flex justify-end gap-2 pt-2 border-t border-[#F3F3EE]">
				<button type="button" onclick={onClose} class="px-4 py-2 text-xs font-medium rounded-xl border border-[#D1D5DB] text-[#374151] hover:bg-gray-50 cursor-pointer">
					Batal
				</button>
				<button
					type="button"
					disabled={busy}
					onclick={handleSubmit}
					class="px-4 py-2 text-xs font-medium rounded-xl text-white transition-colors cursor-pointer disabled:opacity-50 {recoveryMode === 'full'
						? 'bg-amber-600 hover:bg-amber-700'
						: 'bg-[#16A34A] hover:bg-[#1D5E37]'}"
				>
					{busy ? 'Memulihkan...' : recoveryMode === 'tab' ? `Pulihkan Tab ${selectedTab}` : 'Bangun Ulang Semua Spreadsheet'}
				</button>
			</div>
		</div>
	</div>
{/if}
