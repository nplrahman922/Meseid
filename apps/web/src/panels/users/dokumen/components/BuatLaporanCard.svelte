<script lang="ts">
	import { exportFinanceReport, getDocumentDownloadUrl } from '../dokumen-api.service';

	interface Props {
		isPro?: boolean;
		onExportSuccess?: (msg: string) => Promise<void> | void;
	}

	let { isPro = true, onExportSuccess }: Props = $props();

	const now = new Date();
	const yyyyMm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
	const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();

	let periodStart = $state(`${yyyyMm}-01`);
	let periodEnd = $state(`${yyyyMm}-${String(lastDay).padStart(2, '0')}`);
	let selectedFormat = $state<'pdf' | 'xlsx'>('pdf');
	let granularity = $state<'auto' | 'daily' | 'weekly' | 'monthly' | 'annual'>('auto');
	let isGenerating = $state(false);
	let feedbackMsg = $state('');
	let errorMsg = $state('');

	function applyMonthPreset(offsetMonths = 0) {
		const d = new Date(now.getFullYear(), now.getMonth() + offsetMonths, 1);
		const end = new Date(d.getFullYear(), d.getMonth() + 1, 0);
		const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
		periodStart = `${ym}-01`;
		periodEnd = `${ym}-${String(end.getDate()).padStart(2, '0')}`;
	}

	async function handleGenerate() {
		errorMsg = '';
		feedbackMsg = '';
		if (!periodStart || !periodEnd || periodEnd < periodStart) {
			errorMsg = 'Rentang tanggal mulai dan tanggal akhir tidak valid.';
			return;
		}
		isGenerating = true;
		try {
			const res = await exportFinanceReport({
				periodStart,
				periodEnd,
				format: selectedFormat,
				granularity,
			});
			feedbackMsg = `Berhasil membuat ${res.fileName} (v${res.versionNo}).`;
			await onExportSuccess?.(feedbackMsg);
			const url = getDocumentDownloadUrl(res.documentId, res.versionNo);
			window.open(url, '_blank');
		} catch (e: any) {
			errorMsg = e?.message || 'Gagal mengekspor laporan.';
		} finally {
			isGenerating = false;
		}
	}
</script>

<div class="bg-[#FAF9F6] rounded-2xl border border-[#E5E5DF] p-5 sm:p-6 space-y-5">
	<div class="flex flex-wrap items-center justify-between gap-2">
		<h2 class="text-base sm:text-lg font-semibold text-[#1F2421]">
			Ekspor Laporan Keuangan
		</h2>
		<div class="flex items-center gap-1.5 text-xs">
			<button type="button" onclick={() => applyMonthPreset(0)} class="px-2.5 py-1 border border-[#D1D5DB] rounded-lg hover:bg-gray-50 cursor-pointer">
				Bulan Ini
			</button>
			<button type="button" onclick={() => applyMonthPreset(-1)} class="px-2.5 py-1 border border-[#D1D5DB] rounded-lg hover:bg-gray-50 cursor-pointer">
				Bulan Lalu
			</button>
		</div>
	</div>

	<div class="grid grid-cols-1 md:grid-cols-2 gap-6">
		<div class="space-y-4">
			<div class="grid grid-cols-2 gap-3">
				<label class="block space-y-1 text-xs">
					<span class="font-semibold text-[#1F2421]">Tanggal Mulai</span>
					<input type="date" bind:value={periodStart} class="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg text-sm" />
				</label>
				<label class="block space-y-1 text-xs">
					<span class="font-semibold text-[#1F2421]">Tanggal Akhir</span>
					<input type="date" bind:value={periodEnd} class="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg text-sm" />
				</label>
			</div>

			<label class="block space-y-1 text-xs">
				<span class="font-semibold text-[#1F2421]">Tampilan Laporan</span>
				<select bind:value={granularity} class="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg text-sm bg-white">
					<option value="auto">Otomatis</option>
					<option value="daily">Harian</option>
					<option value="weekly">Mingguan</option>
					<option value="monthly">Bulanan</option>
					<option value="annual">Tahunan</option>
				</select>
			</label>
		</div>

		<div class="space-y-4 flex flex-col justify-between">
			<div class="space-y-2.5">
				<span class="block text-xs font-semibold text-[#1F2421]">Format Ekspor</span>
				<div class="flex items-center gap-3">
					<button
						type="button"
						onclick={() => (selectedFormat = 'pdf')}
						class="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium rounded-lg border cursor-pointer {selectedFormat === 'pdf'
							? 'border-[#1D5E37] bg-[#1D5E37] text-white'
							: 'border-[#D1D5DB] bg-white text-[#4B5563]'}"
					>
						<span>PDF Resmi</span>
						{#if selectedFormat === 'pdf'}
							<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
								<polyline points="20 6 9 17 4 12" />
							</svg>
						{/if}
					</button>
					<button
						type="button"
						onclick={() => (selectedFormat = 'xlsx')}
						class="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium rounded-lg border cursor-pointer {selectedFormat === 'xlsx'
							? 'border-[#1D5E37] bg-[#1D5E37] text-white'
							: 'border-[#D1D5DB] bg-white text-[#4B5563]'}"
					>
						<span>Excel (.xlsx)</span>
						{#if selectedFormat === 'xlsx'}
							<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
								<polyline points="20 6 9 17 4 12" />
							</svg>
						{/if}
					</button>
				</div>
				<p class="text-xs text-[#6B726D] leading-relaxed">
					Arsip periode yang sama otomatis disimpan sebagai versi baru tanpa menimpa file lama.
				</p>
			</div>

			<div class="space-y-2">
				{#if errorMsg}
					<div class="text-xs text-red-700 bg-red-50 border border-red-200 p-2 rounded-lg">{errorMsg}</div>
				{/if}
				{#if feedbackMsg}
					<div class="text-xs text-[#166534] bg-[#EEF5F0] border border-[#D1E0D3] p-2 rounded-lg">{feedbackMsg}</div>
				{/if}
				<button
					type="button"
					onclick={handleGenerate}
					disabled={isGenerating || !isPro}
					class="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-5 py-2.5 text-xs sm:text-sm font-medium text-white bg-[#16A34A] hover:bg-[#1D5E37] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
				>
					<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
						<polyline points="7 10 12 15 17 10" />
						<line x1="12" y1="15" x2="12" y2="3" />
					</svg>
					<span>{!isPro ? 'Khusus Paket Pro' : isGenerating ? 'Merender Dokumen...' : `Buat & Unduh ${selectedFormat.toUpperCase()}`}</span>
				</button>
			</div>
		</div>
	</div>
</div>
