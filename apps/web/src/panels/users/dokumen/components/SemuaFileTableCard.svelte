<script lang="ts">
	import { getDocumentDownloadUrl } from '../dokumen-api.service';
	import type { BackendDocumentRecord, DocumentKind } from '../dokumen.types';
	import DocHistoryEditModal from './DocHistoryEditModal.svelte';

	interface Props {
		isPro?: boolean;
		records?: BackendDocumentRecord[];
		loading?: boolean;
		selectedKind?: DocumentKind | '';
		onChangeKind?: (kind: DocumentKind | '') => void;
		onMutated?: (msg: string) => Promise<void> | void;
	}

	let {
		isPro = true,
		records = [],
		loading = false,
		selectedKind = '',
		onChangeKind,
		onMutated,
	}: Props = $props();

	let modalDoc = $state<BackendDocumentRecord | null>(null);
	let modalMode = $state<'history' | 'edit' | null>(null);

	function formatSize(bytes?: number | null): string {
		if (!bytes) return '-';
		if (bytes < 1024) return `${bytes} B`;
		return `${Math.round(bytes / 1024)} KB`;
	}

	const KIND_LABELS: Record<string, string> = {
		laporan: 'Laporan',
		invoice: 'Invoice',
		quotation: 'Penawaran',
		receipt: 'Kwitansi',
		struk: 'Struk',
		lainnya: 'Lainnya',
		inbound: 'Masuk',
	};
</script>

<div class="bg-[#FAF9F6] rounded-2xl border border-[#E5E5DF] p-5 sm:p-6 space-y-5 shadow-xs">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<h2 class="text-base sm:text-lg font-semibold text-[#1F2421]">Arsip Semua Dokumen</h2>
		<div class="flex flex-wrap items-center gap-2 text-xs">
			{#each [
				{ k: '', label: 'Semua' },
				{ k: 'laporan', label: 'Laporan' },
				{ k: 'invoice', label: 'Invoice' },
				{ k: 'quotation', label: 'Penawaran' },
				{ k: 'receipt', label: 'Kwitansi' },
			] as opt}
				<button
					type="button"
					onclick={() => onChangeKind?.(opt.k as DocumentKind | '')}
					class="px-3.5 py-1.5 rounded-xl border cursor-pointer transition-colors {selectedKind === opt.k ? 'border-[#1D5E37] bg-[#1D5E37] text-white font-medium' : 'border-[#D1D5DB] bg-white text-[#4B5563] hover:bg-gray-50'}"
				>
					{opt.label}
				</button>
			{/each}
		</div>
	</div>

	{#if loading}
		<div class="py-8 text-center text-xs text-[#6B726D]">Memuat arsip dokumen...</div>
	{:else if records.length === 0}
		<div class="py-8 text-center text-xs text-[#6B726D]">
			Belum ada dokumen tersimpan pada kategori ini. Gunakan formulir di atas untuk mengekspor laporan atau membuat dokumen baru.
		</div>
	{:else}
		<div class="overflow-x-auto border-t border-[#E5E5DF] pt-1">
			<table class="w-full text-left text-xs">
				<thead>
					<tr class="text-[11px] uppercase tracking-wider text-[#6B726D] border-b border-[#E5E5DF]">
						<th class="py-3 pr-4 font-medium">Dokumen</th>
						<th class="py-3 px-3 font-medium">Jenis</th>
						<th class="py-3 px-3 font-medium">Status</th>
						<th class="py-3 px-3 font-medium">Versi</th>
						<th class="py-3 px-3 font-medium text-right">Ukuran</th>
						<th class="py-3 pl-3 font-medium text-right">Tindakan</th>
					</tr>
				</thead>
				<tbody class="divide-y divide-[#F3F3EE]">
					{#each records as doc (doc.id)}
						{@const latest = doc.versions?.[0]}
						<tr class="hover:bg-[#FAF9F6] transition-colors">
							<td class="py-3.5 pr-4">
								<div class="font-medium text-[#1F2421]">{doc.title}</div>
								{#if doc.period_start && doc.period_end}
									<div class="text-[11px] font-mono text-[#6B726D] mt-0.5">{doc.period_start} s.d. {doc.period_end}</div>
								{/if}
							</td>
							<td class="py-3.5 px-3 text-[#4B5563] font-medium">
								{KIND_LABELS[doc.kind] || doc.kind}
							</td>
							<td class="py-3.5 px-3">
								{#if doc.sync_status === 'outdated'}
									<span class="inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-amber-100 text-amber-800 border border-amber-200">
										Perlu Diperbarui
									</span>
								{:else}
									<span class="inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#EAEFE9] text-[#1D5E37]">
										Terbaru
									</span>
								{/if}
							</td>
							<td class="py-3.5 px-3 font-mono text-[#4B5563]">v{doc.latest_version_no}</td>
							<td class="py-3.5 px-3 font-mono text-[#4B5563] text-right tabular-nums">{formatSize(latest?.byte_size)}</td>
							<td class="py-3.5 pl-3 text-right whitespace-nowrap">
								<div class="inline-flex items-center justify-end gap-1.5">
									<a
										href={getDocumentDownloadUrl(doc.id, doc.latest_version_no)}
										target="_blank"
										title="Unduh dokumen"
										aria-label="Unduh dokumen"
										class="p-1.5 rounded-lg text-[#16A34A] hover:bg-[#EAEFE9] transition-colors"
									>
										<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
											<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
											<polyline points="7 10 12 15 17 10" />
											<line x1="12" y1="15" x2="12" y2="3" />
										</svg>
									</a>
									{#if doc.snapshot_json && isPro}
										<button
											type="button"
											onclick={() => {
												modalDoc = doc;
												modalMode = 'edit';
											}}
											title="Ubah isi dokumen"
											aria-label="Ubah isi dokumen"
											class="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
										>
											<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
												<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
												<path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
											</svg>
										</button>
									{/if}
									<button
										type="button"
										onclick={() => {
											modalDoc = doc;
											modalMode = 'history';
										}}
										title="Lihat riwayat versi ({doc.versions.length})"
										aria-label="Lihat riwayat versi"
										class="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[#374151] hover:bg-gray-100 transition-colors cursor-pointer"
									>
										<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
											<circle cx="12" cy="12" r="10" />
											<polyline points="12 6 12 12 16 14" />
										</svg>
										<span class="font-mono text-[11px]">{doc.versions.length}</span>
									</button>
								</div>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</div>

<DocHistoryEditModal
	{isPro}
	doc={modalDoc}
	mode={modalMode}
	onClose={() => {
		modalDoc = null;
		modalMode = null;
	}}
	onMutated={async (msg) => {
		await onMutated?.(msg);
	}}
/>
