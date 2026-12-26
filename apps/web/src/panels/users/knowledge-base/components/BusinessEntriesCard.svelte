<script lang="ts">
	import { getKnowledgeBaseMediaUrl } from '../knowledge-base-api.service';
	import type { KnowledgeBaseEntry } from '../knowledge-base.types';

	interface Props {
		entries?: KnowledgeBaseEntry[];
		isLoading?: boolean;
		onEditEntry?: (entry: KnowledgeBaseEntry) => void;
		onDeleteEntry?: (entry: KnowledgeBaseEntry) => void;
	}

	let {
		entries = [],
		isLoading = false,
		onEditEntry,
		onDeleteEntry
	}: Props = $props();

	let searchQuery = $state('');
	let selectedCategory = $state('Semua');

	let categories = $derived([
		'Semua',
		...Array.from(new Set(entries.map((e) => e.category).filter(Boolean)))
	]);

	let filteredEntries = $derived(
		entries.filter((entry) => {
			const matchesCategory =
				selectedCategory === 'Semua' || entry.category === selectedCategory;
			const query = searchQuery.toLowerCase().trim();
			const matchesSearch =
				!query ||
				entry.title.toLowerCase().includes(query) ||
				entry.content.toLowerCase().includes(query);
			return matchesCategory && matchesSearch;
		})
	);

	function formatDate(val?: string): string {
		if (!val) return 'Baru saja';
		try {
			const d = new Date(val);
			if (isNaN(d.getTime())) return val;
			return d.toLocaleDateString('id-ID', {
				day: 'numeric',
				month: 'short',
				hour: '2-digit',
				minute: '2-digit'
			});
		} catch {
			return val;
		}
	}
</script>

<div class="bg-white rounded-2xl border border-[#E5E7EB] p-5 sm:p-6 space-y-5 shadow-xs">
	<!-- Card Title -->
	<div class="flex items-center justify-between">
		<h2 class="text-base sm:text-lg font-intel font-medium text-[#111111]">
			Entri usaha
		</h2>
		{#if isLoading}
			<span class="text-xs font-inter text-[#0E6B2B] animate-pulse">Memuat data...</span>
		{/if}
	</div>

	<!-- Search Input -->
	<div class="space-y-1.5">
		<label for="kb-search-input" class="block text-xs font-intel font-medium text-[#111111]">
			Cari entri
		</label>
		<input
			id="kb-search-input"
			type="text"
			bind:value={searchQuery}
			placeholder="Cari judul atau jawaban..."
			class="w-full px-3.5 py-2.5 bg-white border border-[#E5E7EB] rounded-xl text-xs sm:text-sm font-intel text-[#111111] placeholder-[#9CA3AF] focus:outline-none focus:ring-1 focus:ring-[#0E6B2B]"
		/>
	</div>

	<!-- Filter by Category & Summary Bar -->
	<div class="flex flex-wrap items-center justify-between gap-3 pt-1">
		<div class="flex items-center gap-2">
			<label for="kb-category-select" class="sr-only">Pilih Kategori</label>
			<select
				id="kb-category-select"
				bind:value={selectedCategory}
				class="px-3 py-1.5 bg-white border border-[#111111] rounded-xl text-xs font-intel text-[#111111] cursor-pointer focus:outline-none"
			>
				{#each categories as cat}
					<option value={cat}>Kategori: {cat}</option>
				{/each}
			</select>
		</div>
		<div class="text-xs font-intel text-[#6B7280]">
			{filteredEntries.length} entri · Urutan: terbaru diperbarui
		</div>
	</div>

	<!-- Table Area -->
	<div class="overflow-x-auto border-t border-[#E5E7EB] pt-2">
		<table class="w-full text-left text-xs font-intel">
			<thead class="text-[#6B7280] border-b border-[#E5E7EB]">
				<tr>
					<th class="py-2.5 px-3 font-normal">Judul / Pertanyaan</th>
					<th class="py-2.5 px-3 font-normal">Kategori</th>
					<th class="py-2.5 px-3 font-normal">Visibilitas</th>
					<th class="py-2.5 px-3 font-normal">Jawaban / Detail</th>
					<th class="py-2.5 px-3 font-normal">Diperbarui</th>
					<th class="py-2.5 px-3 font-normal text-right">Tindakan</th>
				</tr>
			</thead>
			<tbody class="divide-y divide-[#F3F4F6]">
				{#if filteredEntries.length === 0}
					<tr>
						<td colspan="6" class="py-8 text-center text-[#9CA3AF] font-intel">
							{#if isLoading}
								Sedang mengambil entri knowledge base...
							{:else if searchQuery}
								Tidak ada entri yang cocok dengan pencarian "{searchQuery}".
							{:else}
								Belum ada entri tersimpan. Klik "Tambah entri" untuk memulai.
							{/if}
						</td>
					</tr>
				{:else}
					{#each filteredEntries as item (item.id)}
						<tr class="hover:bg-[#F9FAFB] transition-colors">
							<td class="py-3 px-3 font-medium text-[#111111] max-w-[180px]">
								{item.title}
							</td>
							<td class="py-3 px-3 text-[#6B7280] whitespace-nowrap">
								{item.category}
							</td>
							<td class="py-3 px-3 whitespace-nowrap">
								{#if item.is_internal}
									<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-amber-50 text-amber-700 border border-amber-200" title="Hanya Asisten Bisnis & Owner">
										<svg class="w-3 h-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
											<rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
											<path d="M7 11V7a5 5 0 0 1 10 0v4" />
										</svg>
										<span>Hanya Asisten</span>
									</span>
								{:else}
									<div class="flex flex-col items-start gap-1">
										<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-green-50 text-[#0E6B2B] border border-green-200" title="Dapat dijawab ke pelanggan umum">
											<svg class="w-3 h-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
												<polyline points="20 6 9 17 4 12" />
											</svg>
											<span>Publik</span>
										</span>
										{#if item.send_as_separate_bubble}
											<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium bg-sky-50 text-sky-700 border border-sky-200" title="Dikirim sebagai bubble pesan terpisah">
												<svg class="w-2.5 h-2.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
													<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
												</svg>
												<span>Bubble Terpisah</span>
											</span>
										{/if}
									</div>
								{/if}
							</td>
							<td class="py-3 px-3 text-[#111111] max-w-xs">
								<div class="truncate" title={item.content}>{item.content}</div>
								{#if item.media && item.media.length > 0}
									<div class="flex items-center gap-1.5 mt-1.5">
										{#each item.media.slice(0, 3) as m (m.id)}
											<img
												src={getKnowledgeBaseMediaUrl(item.id, m.id)}
												alt={m.alt_description || m.file_name}
												class="w-7 h-7 rounded object-cover border border-[#E5E7EB]"
											/>
										{/each}
										<span class="text-[10px] font-medium text-[#0E6B2B] bg-green-50 border border-green-200 px-1.5 py-0.5 rounded">
											{item.media.length} Foto
										</span>
									</div>
								{/if}
							</td>
							<td class="py-3 px-3 text-[#6B7280] whitespace-nowrap">
								{formatDate(item.updated_at || item.updatedAt || item.created_at)}
							</td>
							<td class="py-3 px-3 text-right whitespace-nowrap">
								<div class="inline-flex items-center justify-end gap-1.5">
									<button
										type="button"
										onclick={() => onEditEntry?.(item)}
										title="Edit entri"
										aria-label="Edit entri"
										class="p-1.5 rounded-lg text-[#374151] hover:text-[#0E6B2B] hover:bg-[#E8F9E6] transition-colors cursor-pointer"
									>
										<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
											<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
											<path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
										</svg>
									</button>
									<button
										type="button"
										onclick={() => onDeleteEntry?.(item)}
										title="Hapus entri"
										aria-label="Hapus entri"
										class="p-1.5 rounded-lg text-red-500 hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
									>
										<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
											<polyline points="3 6 5 6 21 6" />
											<path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
										</svg>
									</button>
								</div>
							</td>
						</tr>
					{/each}
				{/if}
			</tbody>
		</table>
	</div>

	<!-- Footer Counter -->
	<div class="text-[11px] font-intel text-[#6B7280] pt-1 border-t border-[#F3F4F6]">
		Menampilkan 1–{filteredEntries.length} dari {entries.length} entri · {selectedCategory === 'Semua' ? 'Semua kategori' : selectedCategory}
	</div>
</div>
