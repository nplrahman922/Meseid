<script lang="ts">
	import type { KbSheetQuota, KbSheetSource } from '../knowledge-base.types';

	interface Props {
		sheets?: KbSheetSource[];
		quota?: KbSheetQuota;
		isLoading?: boolean;
		syncingIds?: string[];
		onConnectSheet?: () => void;
		onEditSheet?: (sheet: KbSheetSource) => void;
		onSyncSheet?: (sheet: KbSheetSource) => void;
		onToggleActive?: (sheet: KbSheetSource) => void;
		onDeleteSheet?: (sheet: KbSheetSource) => void;
	}

	let {
		sheets = [],
		quota = { used: 0, limit: 2, tier: 'free' },
		isLoading = false,
		syncingIds = [],
		onConnectSheet,
		onEditSheet,
		onSyncSheet,
		onToggleActive,
		onDeleteSheet
	}: Props = $props();

	function formatSyncTime(iso: string | null): string {
		if (!iso) return 'Belum disinkronkan';
		const d = new Date(iso);
		if (isNaN(d.getTime())) return iso;
		return d.toLocaleString('id-ID', {
			day: '2-digit',
			month: 'short',
			hour: '2-digit',
			minute: '2-digit'
		});
	}

	function formatTtlLabel(sec: number): string {
		if (sec < 3600) return `${Math.round(sec / 60)} menit`;
		return `${Math.round(sec / 3600)} jam`;
	}
</script>

<div class="bg-white rounded-2xl border border-[#E5E7EB] p-5 sm:p-6 space-y-5 shadow-xs">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<div class="space-y-0.5">
			<h2 class="text-base sm:text-lg font-intel font-medium text-[#111111]">
				Sumber Live Spreadsheet
			</h2>
			<p class="text-xs text-[#6B7280] font-intel">
				AI membaca data operasional terbaru (stok, jadwal, harga, ketersediaan) hanya dari kolom yang Anda izinkan.
			</p>
		</div>
		<div class="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs font-intel text-[#374151]">
			<span>{quota.used} / {quota.limit} sumber</span>
			<span class="text-[#9CA3AF]">|</span>
			<span class="font-medium text-[#0E6B2B]">Paket {quota.tier === 'pro' ? 'Pro' : 'Gratis'}</span>
		</div>
	</div>

	{#if isLoading && sheets.length === 0}
		<div class="py-10 text-center text-xs font-intel text-[#6B7280] animate-pulse">
			Memuat daftar sumber Live Spreadsheet...
		</div>
	{:else if sheets.length === 0}
		<div class="rounded-2xl border border-dashed border-[#D1D5DB] bg-[#F9FAFB] p-8 text-center space-y-4">
			<div class="w-12 h-12 rounded-2xl bg-[#F0FDF4] border border-[#C6F0C2] text-[#0E6B2B] flex items-center justify-center mx-auto">
				<svg class="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
					<line x1="3" y1="9" x2="21" y2="9" />
					<line x1="3" y1="15" x2="21" y2="15" />
					<line x1="9" y1="9" x2="9" y2="21" />
				</svg>
			</div>
			<div class="space-y-1 max-w-md mx-auto">
				<h3 class="text-sm font-intel font-semibold text-[#111111]">
					Belum ada Spreadsheet yang terhubung
				</h3>
				<p class="text-xs font-intel text-[#6B7280] leading-relaxed">
					Hubungkan Google Sheets stok produk, jadwal layanan, daftar kamar, atau ketersediaan mentor agar AI selalu menjawab berdasarkan data terbaru.
				</p>
			</div>
			{#if onConnectSheet}
				<button
					type="button"
					onclick={onConnectSheet}
					class="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-intel font-medium text-[#111111] bg-[#1ED10E] hover:bg-[#1bb80d] transition-colors rounded-xl cursor-pointer shadow-xs"
				>
					<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<line x1="12" y1="5" x2="12" y2="19" />
						<line x1="5" y1="12" x2="19" y2="12" />
					</svg>
					<span>Hubungkan Spreadsheet Pertama</span>
				</button>
			{/if}
		</div>
	{:else}
		<div class="space-y-3">
			{#each sheets as sheet (sheet.id)}
				{@const isSyncing = syncingIds.includes(sheet.id)}
				<div class="rounded-2xl border border-[#E5E7EB] p-4 sm:p-5 space-y-3 transition-colors {sheet.is_active ? 'bg-white' : 'bg-[#F9FAFB] opacity-80'}">
					<div class="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
						<div class="space-y-1.5 min-w-0">
							<div class="flex flex-wrap items-center gap-2">
								<h3 class="text-sm font-intel font-semibold text-[#111111] truncate">
									{sheet.title}
								</h3>
								<span class="px-2 py-0.5 rounded-full text-[11px] font-intel bg-[#F3F4F6] text-[#374151] border border-[#E5E7EB]">
									{sheet.category}
								</span>
								{#if sheet.is_internal}
									<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-intel font-medium bg-amber-50 text-amber-800 border border-amber-200">
										<svg class="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
											<rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
											<path d="M7 11V7a5 5 0 0 1 10 0v4" />
										</svg>
										<span>Internal Owner</span>
									</span>
								{:else}
									<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-intel font-medium bg-[#E8F9E6] text-[#0E6B2B] border border-[#C6F0C2]">
										<svg class="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
											<circle cx="12" cy="12" r="10" />
											<line x1="2" y1="12" x2="22" y2="12" />
											<path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
										</svg>
										<span>Publik</span>
									</span>
								{/if}
								{#if sheet.sync_status === 'synced'}
									<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-intel bg-[#F0FDF4] text-[#166534] border border-[#DCFCE7]">
										<span class="w-1.5 h-1.5 rounded-full bg-[#1ED10E]"></span>
										<span>Tersinkronisasi</span>
									</span>
								{:else if sheet.sync_status === 'error'}
									<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-intel bg-red-50 text-red-700 border border-red-200">
										<span class="w-1.5 h-1.5 rounded-full bg-red-500"></span>
										<span>Gagal sinkron</span>
									</span>
								{:else}
									<span class="px-2 py-0.5 rounded-full text-[11px] font-intel bg-gray-100 text-gray-600">
										Menunggu sinkron
									</span>
								{/if}
							</div>

							<div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-intel text-[#6B7280]">
								<span>Tab: <strong class="text-[#374151]">{sheet.sheet_name}</strong></span>
								<span>Baris valid: <strong class="text-[#374151]">{sheet.row_count}</strong></span>
								<span>Refresh otomatis: tiap {formatTtlLabel(sheet.sync_ttl_seconds)}</span>
								<span>Pembaruan terakhir: {formatSyncTime(sheet.last_synced_at)}</span>
							</div>
						</div>

						<div class="flex items-center gap-1.5 shrink-0">
							<button
								type="button"
								onclick={() => onToggleActive?.(sheet)}
								title={sheet.is_active ? 'Nonaktifkan sumber ini dari konteks AI' : 'Aktifkan sumber ini ke konteks AI'}
								aria-label={sheet.is_active ? 'Nonaktifkan sumber Spreadsheet' : 'Aktifkan sumber Spreadsheet'}
								class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-intel font-medium border cursor-pointer transition-colors {sheet.is_active ? 'bg-[#F0FDF4] border-[#C6F0C2] text-[#0E6B2B] hover:bg-[#DCFCE7]' : 'bg-gray-100 border-gray-200 text-gray-600 hover:bg-gray-200'}"
							>
								<span>{sheet.is_active ? 'Aktif' : 'Nonaktif'}</span>
							</button>

							<button
								type="button"
								disabled={isSyncing}
								onclick={() => onSyncSheet?.(sheet)}
								title="Sinkronkan ulang dari Google Sheets sekarang"
								aria-label="Sinkronkan ulang Spreadsheet"
								class="p-2 rounded-lg border border-[#E5E7EB] bg-white hover:bg-gray-50 text-[#374151] cursor-pointer disabled:opacity-50"
							>
								<svg class="w-4 h-4 {isSyncing ? 'animate-spin text-[#0E6B2B]' : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
									<path d="M21 12a9 9 0 1 1-2.64-6.36" />
									<polyline points="21 3 21 9 15 9" />
								</svg>
							</button>

							{#if sheet.spreadsheet_url}
								<a
									href={sheet.spreadsheet_url}
									target="_blank"
									rel="noopener noreferrer"
									title="Buka file di Google Sheets"
									aria-label="Buka file di Google Sheets"
									class="p-2 rounded-lg border border-[#E5E7EB] bg-white hover:bg-gray-50 text-[#0E6B2B]"
								>
									<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
										<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
										<polyline points="15 3 21 3 21 9" />
										<line x1="10" y1="14" x2="21" y2="3" />
									</svg>
								</a>
							{/if}

							<button
								type="button"
								onclick={() => onEditSheet?.(sheet)}
								title="Atur kolom yang dibaca AI dan aturan baca"
								aria-label="Atur sumber Spreadsheet"
								class="p-2 rounded-lg border border-[#E5E7EB] bg-white hover:bg-gray-50 text-[#374151] cursor-pointer"
							>
								<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
									<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
									<path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
								</svg>
							</button>

							<button
								type="button"
								onclick={() => onDeleteSheet?.(sheet)}
								title="Hapus tautan dari Meseid (file Google Drive tidak terhapus)"
								aria-label="Hapus tautan Spreadsheet"
								class="p-2 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-600 cursor-pointer"
							>
								<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
									<polyline points="3 6 5 6 21 6" />
									<path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
								</svg>
							</button>
						</div>
					</div>

					{#if sheet.sync_status === 'error' && sheet.last_sync_error}
						<div class="px-3 py-2 rounded-xl bg-red-50 border border-red-200 text-xs font-intel text-red-700">
							{sheet.last_sync_error}
						</div>
					{/if}

					<div class="pt-2 border-t border-[#F3F4F6] space-y-1.5">
						<div class="text-[11px] font-intel font-medium text-[#6B7280]">
							Kolom yang dibaca AI ({sheet.selected_columns.length} kolom):
						</div>
						<div class="flex flex-wrap gap-1.5">
							{#each sheet.selected_columns as col}
								<span class="px-2 py-0.5 rounded-md text-[11px] font-intel bg-[#F8FAFC] border border-[#E2E8F0] text-[#111111]">
									{col}
								</span>
							{/each}
						</div>
						{#if sheet.ai_instructions}
							<p class="text-[11px] font-intel text-[#4B5563] pt-1">
								<span class="font-medium text-[#111111]">Aturan baca AI:</span> {sheet.ai_instructions}
							</p>
						{/if}
					</div>
				</div>
			{/each}
		</div>
	{/if}
</div>
